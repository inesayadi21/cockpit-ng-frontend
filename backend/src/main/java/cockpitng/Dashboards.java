package cockpitng;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Tableaux de bord : lecture, enregistrement, partage. Toutes les règles de droits sont ici. */
@Service
@Transactional
public class Dashboards {

  static final int MAX_PER_USER = 200;
  static final int MAX_WIDGETS = 30;
  static final int MAX_VERSIONS = 10;
  static final int MAX_CONFIG = 1_000_000;
  static final String PUBLISHED = "Publié";
  static final String DRAFT = "Brouillon";
  static final String PRIVATE = "Privé";
  private static final Set<String> ACCESS = Set.of(PRIVATE, "Utilisateurs désignés", "Groupe", "Organisation");

  /** Du plus faible au plus fort : l'ordre sert aux comparaisons. */
  public enum Right { none, read, edit, owner }

  public record Share(String name, String role) {}

  record Stored(String id, String ownerId, String name, String description, String color, String tags, String access,
                String status, boolean archived, String config, int version, int views,
                OffsetDateTime createdAt, OffsetDateTime updatedAt) {}

  record Preference(String dashboardId, boolean favorite, String folder) {}

  record ShareRow(String dashboardId, String name, boolean canEdit) {}

  /** Carte d'accueil, telle que le front l'attend. */
  public record Meta(String id, String name, String description, String access, OffsetDateTime updatedAt,
                     OffsetDateTime createdAt, String owner, JsonNode tags, String folder, boolean favorite,
                     boolean archived, boolean shared, String color, List<Share> people, int views,
                     String right, int version) {}

  public record View(Meta meta, JsonNode config) {}

  public record Version(OffsetDateTime savedAt, JsonNode config) {}

  public record Creation(String id, String description, String color, List<String> tags, JsonNode config) {}

  public record Saved(int version, OffsetDateTime updatedAt) {}

  public record Notice(String dashboardId, String name, String owner, String role, boolean seen, OffsetDateTime at) {}

  private final JdbcClient db;
  private final JsonMapper json;
  private final Users users;
  private final Audit audit;

  Dashboards(JdbcClient db, JsonMapper json, Users users, Audit audit) {
    this.db = db;
    this.json = json;
    this.users = users;
    this.audit = audit;
  }

  // ---------- Droits ----------

  /**
   * Le seul endroit qui décide qui a le droit de faire quoi.
   * Un brouillon ou un tableau archivé n'est visible que par son propriétaire (cahier §4.1).
   */
  static Right rightOf(Users.Account user, Stored d, List<ShareRow> shares, Users.Account owner) {
    if (d.ownerId().equals(user.id())) return Right.owner;
    if (!PUBLISHED.equals(d.status()) || d.archived() || PRIVATE.equals(d.access())) return Right.none;
    var mine = shares.stream().filter(s -> s.name().equals(user.name()) || s.name().equals(user.team())).toList();
    if (mine.stream().anyMatch(ShareRow::canEdit)) return Right.edit;
    boolean sameTeam = "Groupe".equals(d.access()) && owner.team() != null && owner.team().equals(user.team());
    return !mine.isEmpty() || sameTeam || "Organisation".equals(d.access()) ? Right.read : Right.none;
  }

  /** Sans droit de lecture, la réponse est « introuvable » : on ne révèle pas que le tableau existe. */
  private Stored require(Users.Account user, String id, Right needed) {
    Stored d = find(id);
    Right right = d == null ? Right.none : rightOf(user, d, sharesOf(id), users.get(d.ownerId()));
    if (right == Right.none) throw new ResponseStatusException(NOT_FOUND, "Tableau de bord introuvable.");
    if (right.compareTo(needed) < 0) throw new ResponseStatusException(FORBIDDEN, "Vous n'avez pas ce droit.");
    return d;
  }

  // ---------- Lecture ----------

  @Transactional(readOnly = true)
  public List<View> visibleTo(Users.Account user) {
    Map<String, Users.Account> owners = users.all().stream().collect(Collectors.toMap(Users.Account::id, Function.identity()));
    Map<String, List<ShareRow>> shares = db.sql("SELECT dashboard_id, name, can_edit FROM dashboard_share ORDER BY name")
        .query(ShareRow.class).list().stream().collect(Collectors.groupingBy(ShareRow::dashboardId));
    Map<String, Preference> preferences = db.sql("SELECT dashboard_id, favorite, folder FROM dashboard_preference WHERE user_id = ?")
        .param(user.id()).query(Preference.class).list().stream()
        .collect(Collectors.toMap(Preference::dashboardId, Function.identity()));

    return db.sql("SELECT * FROM dashboard ORDER BY updated_at DESC").query(Stored.class).list().stream().map(d -> {
      var people = shares.getOrDefault(d.id(), List.of());
      var owner = owners.get(d.ownerId());
      Right right = rightOf(user, d, people, owner);
      if (right == Right.none) return null;
      boolean mine = right == Right.owner;
      var p = preferences.getOrDefault(d.id(), new Preference(d.id(), false, null));
      // La liste des personnes ayant accès ne regarde que le propriétaire
      var names = mine ? people.stream().map(s -> new Share(s.name(), s.canEdit() ? "Edition" : "Lecture")).toList() : null;
      return new View(new Meta(d.id(), d.name(), d.description(), d.access(), d.updatedAt(), d.createdAt(),
          mine ? "Vous" : owner.name(), json.readTree(d.tags()), p.folder(), p.favorite(), d.archived(), !mine,
          d.color(), names, d.views(), right.name(), d.version()), json.readTree(d.config()));
    }).filter(Objects::nonNull).toList();
  }

  @Transactional(readOnly = true)
  public List<Version> versions(Users.Account user, String id) {
    require(user, id, Right.edit);
    return db.sql("SELECT saved_at, config FROM dashboard_version WHERE dashboard_id = ? ORDER BY id DESC").param(id)
        .query((rs, i) -> new Version(rs.getObject("saved_at", OffsetDateTime.class), json.readTree(rs.getString("config"))))
        .list();
  }

  // ---------- Création, modification, suppression ----------

  public Saved create(Users.Account user, Creation c) {
    Checks.id(c.id());
    if (find(c.id()) != null) throw new ResponseStatusException(CONFLICT, "Cet identifiant est déjà pris.");
    int count = db.sql("SELECT COUNT(*) FROM dashboard WHERE owner_id = ?").param(user.id()).query(Integer.class).single();
    if (count >= MAX_PER_USER) throw new ResponseStatusException(CONFLICT, "Limite de tableaux de bord atteinte.");
    String description = Checks.text(c.description(), 1000);
    if (c.color() == null || !c.color().matches("#[0-9a-fA-F]{3,8}")) throw new ResponseStatusException(BAD_REQUEST, "Couleur invalide.");
    List<String> tags = c.tags() == null ? List.of() : c.tags();
    if (tags.size() > 20 || tags.stream().anyMatch(t -> t == null || t.length() > 60)) {
      throw new ResponseStatusException(BAD_REQUEST, "Étiquettes invalides.");
    }
    ObjectNode config = checked(user, c.config(), c.id(), DRAFT);
    var now = OffsetDateTime.now();
    db.sql("""
            INSERT INTO dashboard (id, owner_id, name, description, color, tags, access, status, config, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
        .params(c.id(), user.id(), name(config), description, c.color(), json.writeValueAsString(tags), PRIVATE, DRAFT,
            json.writeValueAsString(config), now, now)
        .update();
    audit.add(user, "Création de tableau de bord", name(config));
    return new Saved(1, now);
  }

  /** `version` est celle que l'auteur avait sous les yeux : si elle a changé entre-temps, on refuse d'écraser. */
  public Saved save(Users.Account user, String id, JsonNode wanted, int version) {
    Stored before = require(user, id, Right.edit);
    String asked = wanted == null ? "" : wanted.path("status").asString("");
    boolean owner = before.ownerId().equals(user.id());
    ObjectNode config = checked(user, wanted, id, owner && PUBLISHED.equals(asked) ? PUBLISHED : before.status());
    var now = OffsetDateTime.now();
    String content = json.writeValueAsString(config);
    int updated = db.sql("""
            UPDATE dashboard SET name = ?, status = ?, config = ?, version = version + 1, updated_at = ?
            WHERE id = ? AND version = ?""")
        .params(name(config), name(config, "status"), content, now, id, version).update();
    if (updated == 0) throw new ResponseStatusException(CONFLICT, "Quelqu'un d'autre a modifié ce tableau de bord.");

    boolean published = !PUBLISHED.equals(before.status()) && PUBLISHED.equals(name(config, "status"));
    ObjectNode old = (ObjectNode) json.readTree(before.config());
    if (!old.put("status", "").equals(config.deepCopy().put("status", ""))) keepVersion(before);
    audit.add(user, published ? "Publication de tableau de bord" : "Modification de tableau de bord", name(config));
    if (published) refreshNotices(id);
    return new Saved(version + 1, now);
  }

  public void delete(Users.Account user, String id) {
    Stored d = require(user, id, Right.owner);
    db.sql("DELETE FROM dashboard WHERE id = ?").param(id).update();
    audit.add(user, "Suppression de tableau de bord", d.name());
  }

  public void archive(Users.Account user, String id, boolean archived) {
    require(user, id, Right.owner);
    db.sql("UPDATE dashboard SET archived = ? WHERE id = ?").params(archived, id).update();
    refreshNotices(id);
  }

  public void prefer(Users.Account user, String id, boolean favorite, String folder) {
    require(user, id, Right.read);
    db.sql("MERGE INTO dashboard_preference (dashboard_id, user_id, favorite, folder) KEY (dashboard_id, user_id) VALUES (?, ?, ?, ?)")
        .params(id, user.id(), favorite, folder == null ? null : Checks.text(folder, 80)).update();
  }

  public void countView(Users.Account user, String id) {
    require(user, id, Right.read);
    db.sql("UPDATE dashboard SET views = views + 1 WHERE id = ?").param(id).update();
  }

  // ---------- Partage ----------

  public void share(Users.Account user, String id, String access, List<Share> wanted) {
    Stored d = require(user, id, Right.owner);
    if (access == null || !ACCESS.contains(access)) throw new ResponseStatusException(BAD_REQUEST, "Niveau de partage inconnu.");
    List<Share> people = PRIVATE.equals(access) || wanted == null ? List.of() : wanted;
    var directory = users.directory();
    for (Share s : people) {
      if (!directory.contains(s.name()) || s.name().equals(user.name())) {
        throw new ResponseStatusException(BAD_REQUEST, "Personne inconnue : " + s.name());
      }
    }
    db.sql("UPDATE dashboard SET access = ?, updated_at = ? WHERE id = ?").params(access, OffsetDateTime.now(), id).update();
    db.sql("DELETE FROM dashboard_share WHERE dashboard_id = ?").param(id).update();
    for (Share s : people) {
      db.sql("MERGE INTO dashboard_share (dashboard_id, name, can_edit) KEY (dashboard_id, name) VALUES (?, ?, ?)")
          .params(id, s.name(), "Edition".equals(s.role())).update();
    }
    String who = people.stream().map(s -> " · " + s.name() + ("Edition".equals(s.role()) ? " (Édition)" : " (Lecture)"))
        .collect(Collectors.joining());
    audit.add(user, "Partage du tableau de bord", d.name() + " · " + access + who);
    refreshNotices(id);
  }

  /** Prévient ceux qui viennent d'obtenir un accès, et retire l'avis de ceux qui l'ont perdu. */
  private void refreshNotices(String id) {
    Stored d = find(id);
    var shares = sharesOf(id);
    var owner = users.get(d.ownerId());
    for (Users.Account u : users.all()) {
      Right right = rightOf(u, d, shares, owner);
      if (right == Right.owner) continue;
      boolean edit = right == Right.edit;
      if (right == Right.none) {
        db.sql("DELETE FROM notification WHERE user_id = ? AND dashboard_id = ?").params(u.id(), id).update();
        continue;
      }
      var known = db.sql("SELECT can_edit FROM notification WHERE user_id = ? AND dashboard_id = ?").params(u.id(), id)
          .query(Boolean.class).optional();
      if (known.isPresent() && known.get() == edit) continue;
      db.sql("MERGE INTO notification (user_id, dashboard_id, can_edit, seen, at) KEY (user_id, dashboard_id) VALUES (?, ?, ?, FALSE, ?)")
          .params(u.id(), id, edit, OffsetDateTime.now()).update();
    }
  }

  @Transactional(readOnly = true)
  public List<Notice> notices(Users.Account user) {
    return db.sql("""
            SELECT n.dashboard_id, d.name, u.name AS owner, CASE WHEN n.can_edit THEN 'Édition' ELSE 'Lecture' END AS role, n.seen, n.at
            FROM notification n JOIN dashboard d ON d.id = n.dashboard_id JOIN app_user u ON u.id = d.owner_id
            WHERE n.user_id = ? ORDER BY n.at DESC LIMIT 50""")
        .param(user.id()).query(Notice.class).list();
  }

  public void noticesSeen(Users.Account user) {
    db.sql("UPDATE notification SET seen = TRUE WHERE user_id = ?").param(user.id()).update();
  }

  // ---------- Outils ----------

  private Stored find(String id) {
    return db.sql("SELECT * FROM dashboard WHERE id = ?").param(id).query(Stored.class).optional().orElse(null);
  }

  private List<ShareRow> sharesOf(String id) {
    return db.sql("SELECT dashboard_id, name, can_edit FROM dashboard_share WHERE dashboard_id = ?").param(id)
        .query(ShareRow.class).list();
  }

  private void keepVersion(Stored d) {
    db.sql("INSERT INTO dashboard_version (dashboard_id, saved_at, config) VALUES (?, ?, ?)")
        .params(d.id(), d.updatedAt(), d.config()).update();
    db.sql("""
            DELETE FROM dashboard_version WHERE dashboard_id = ? AND id NOT IN
              (SELECT id FROM dashboard_version WHERE dashboard_id = ? ORDER BY id DESC LIMIT ?)""")
        .params(d.id(), d.id(), MAX_VERSIONS).update();
  }

  /** Vérifie ce que le navigateur envoie ; l'identifiant et le statut viennent toujours du serveur. */
  private ObjectNode checked(Users.Account user, JsonNode wanted, String id, String status) {
    if (!(wanted instanceof ObjectNode o) || !o.path("widgets").isArray() || !o.path("filters").isArray()) {
      throw new ResponseStatusException(BAD_REQUEST, "Configuration invalide.");
    }
    if (o.path("widgets").size() > MAX_WIDGETS) throw new ResponseStatusException(BAD_REQUEST, "Trop de widgets.");
    Checks.required(o.path("name").asString(""), 200);
    for (JsonNode w : o.path("widgets")) {
      if (!w.isObject() || !w.path("id").isString() || !w.path("kind").isString()) {
        throw new ResponseStatusException(BAD_REQUEST, "Widget invalide.");
      }
    }
    ObjectNode config = o.deepCopy();
    config.put("id", id).put("status", status);
    if (json.writeValueAsString(config).length() > MAX_CONFIG) throw new ResponseStatusException(BAD_REQUEST, "Tableau de bord trop volumineux.");
    refuseHiddenQueries(user, config, id);
    return config;
  }

  /** Sans ce contrôle, citer la requête privée d'un collègue dans son propre tableau suffirait pour la lire. */
  private void refuseHiddenQueries(Users.Account user, JsonNode config, String id) {
    Set<String> readable = queryIds(user);
    Set<String> already = db.sql("SELECT config FROM dashboard WHERE id = ?").param(id).query(String.class).optional()
        .map(c -> usedQueries(json.readTree(c))).orElse(Set.of());
    for (String q : usedQueries(config)) {
      if (readable.contains(q) || already.contains(q)) continue;
      boolean exists = db.sql("SELECT COUNT(*) FROM data_query WHERE id = ?").param(q).query(Integer.class).single() > 0;
      if (exists) throw new ResponseStatusException(FORBIDDEN, "Une requête de ce tableau de bord ne vous est pas accessible.");
    }
  }

  /** Requêtes que l'utilisateur peut lire : les siennes, les partagées, et celles de ses tableaux de bord visibles. */
  @Transactional(readOnly = true)
  public Set<String> queryIds(Users.Account user) {
    Set<String> ids = visibleTo(user).stream().flatMap(v -> usedQueries(v.config()).stream()).collect(Collectors.toSet());
    ids.addAll(db.sql("SELECT id FROM data_query WHERE owner_id = ? OR shared").param(user.id()).query(String.class).list());
    return ids;
  }

  private static Set<String> usedQueries(JsonNode config) {
    return config.path("widgets").valueStream().map(w -> w.path("queryId").asString(""))
        .filter(q -> !q.isEmpty()).collect(Collectors.toSet());
  }

  private static String name(JsonNode config) {
    return name(config, "name");
  }

  private static String name(JsonNode config, String field) {
    return config.path(field).asString("");
  }
}
