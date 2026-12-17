package cockpitng;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Requêtes de données : leur définition seulement. Le calcul est encore fait par le front. */
@Service
@Transactional
public class Queries {

  static final int MAX_PER_USER = 50;
  static final int MAX_SHARED = 200;

  record Stored(String id, String ownerId, String name, boolean shared, String content, OffsetDateTime updatedAt) {}

  private final JdbcClient db;
  private final JsonMapper json;
  private final Dashboards dashboards;
  private final Audit audit;

  Queries(JdbcClient db, JsonMapper json, Dashboards dashboards, Audit audit) {
    this.db = db;
    this.json = json;
    this.dashboards = dashboards;
    this.audit = audit;
  }

  @Transactional(readOnly = true)
  public List<ObjectNode> visibleTo(Users.Account user) {
    var ids = dashboards.queryIds(user);
    return db.sql("SELECT * FROM data_query ORDER BY updated_at DESC").query(Stored.class).list().stream()
        .filter(q -> ids.contains(q.id()))
        .map(q -> ((ObjectNode) json.readTree(q.content()))
            .put("updatedAt", q.updatedAt().toString()).put("editable", canEdit(user, q)))
        .toList();
  }

  /** L'administrateur gère aussi le catalogue partagé (cahier §2.2). */
  private static boolean canEdit(Users.Account user, Stored q) {
    return q.ownerId().equals(user.id()) || (user.admin() && q.shared());
  }

  public void create(Users.Account user, JsonNode wanted) {
    ObjectNode q = checked(wanted);
    String id = Checks.id(q.path("id").asString(""));
    if (find(id) != null) throw new ResponseStatusException(CONFLICT, "Cet identifiant est déjà pris.");
    boolean shared = q.path("shared").asBoolean(false);
    if (shared) onlyAdminShares(user);
    checkRoom(user, shared);
    db.sql("INSERT INTO data_query (id, owner_id, name, shared, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .params(id, user.id(), q.path("name").asString(), shared, json.writeValueAsString(q), OffsetDateTime.now()).update();
    audit.add(user, "Création de requête", q.path("name").asString());
  }

  public void update(Users.Account user, String id, JsonNode wanted) {
    Stored before = require(user, id);
    ObjectNode q = checked(wanted).put("id", id);
    boolean shared = q.path("shared").asBoolean(false);
    // Une requête déjà partagée le reste pour son auteur ; la rendre partagée demande l'administrateur
    if (shared && !before.shared()) onlyAdminShares(user);
    if (shared != before.shared()) checkRoom(user, shared);
    db.sql("UPDATE data_query SET name = ?, shared = ?, content = ?, updated_at = ? WHERE id = ?")
        .params(q.path("name").asString(), q.path("shared").asBoolean(false), json.writeValueAsString(q), OffsetDateTime.now(), id)
        .update();
    audit.add(user, "Modification de requête", q.path("name").asString());
  }

  public void delete(Users.Account user, String id) {
    Stored q = require(user, id);
    db.sql("DELETE FROM data_query WHERE id = ?").param(id).update();
    audit.add(user, "Suppression de requête", q.name());
  }

  /** Le catalogue partagé est géré par l'administrateur (cahier §2.2) : sinon chacun pourrait le remplir pour tous. */
  private static void onlyAdminShares(Users.Account user) {
    if (!user.admin()) throw new ResponseStatusException(FORBIDDEN, "Seul un administrateur peut partager une requête.");
  }

  /** Limites : 50 requêtes personnelles par personne, 200 dans le catalogue partagé. */
  private void checkRoom(Users.Account user, boolean shared) {
    int count = shared
        ? db.sql("SELECT COUNT(*) FROM data_query WHERE shared").query(Integer.class).single()
        : db.sql("SELECT COUNT(*) FROM data_query WHERE owner_id = ? AND NOT shared").param(user.id()).query(Integer.class).single();
    if (count >= (shared ? MAX_SHARED : MAX_PER_USER)) throw new ResponseStatusException(CONFLICT, "Limite de requêtes atteinte.");
  }

  private Stored require(Users.Account user, String id) {
    Stored q = find(id);
    if (q == null || !dashboards.queryIds(user).contains(id)) throw new ResponseStatusException(NOT_FOUND, "Requête introuvable.");
    if (!canEdit(user, q)) throw new ResponseStatusException(FORBIDDEN, "Cette requête appartient à quelqu'un d'autre.");
    return q;
  }

  private Stored find(String id) {
    return db.sql("SELECT * FROM data_query WHERE id = ?").param(id).query(Stored.class).optional().orElse(null);
  }

  private ObjectNode checked(JsonNode wanted) {
    if (!(wanted instanceof ObjectNode o) || !o.path("sourceIds").isArray() || !o.path("conditions").isArray()
        || o.toString().length() > 200_000) {
      throw new ResponseStatusException(BAD_REQUEST, "Requête invalide.");
    }
    Checks.required(o.path("name").asString(""), 200);
    ObjectNode q = o.deepCopy();
    q.remove("editable"); // calculé à chaque lecture, jamais enregistré
    return q;
  }
}
