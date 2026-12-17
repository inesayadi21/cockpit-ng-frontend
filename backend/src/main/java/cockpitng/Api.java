package cockpitng;

import java.security.Principal;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

/** Adresses du serveur. Aucune règle ici : chaque méthode transmet au bon service, avec l'utilisateur connecté. */
@RestController
@RequestMapping("/api")
class Api {

  record Save(JsonNode config, int version) {}

  record Sharing(String access, List<Dashboards.Share> people) {}

  record Preference(boolean favorite, String folder) {}

  record Archive(boolean archived) {}

  record Event(String event, String detail) {}

  record Signup(String username, String name, String password) {}

  /** Seules actions que le serveur ne voit pas lui-même : le front les lui signale. */
  private static final Set<String> FRONT_EVENTS = Set.of("Export de données");

  private final Users users;
  private final Dashboards dashboards;
  private final Queries queries;
  private final Audit audit;
  private final Throttle throttle;

  Api(Users users, Dashboards dashboards, Queries queries, Audit audit, Throttle throttle) {
    this.throttle = throttle;
    this.users = users;
    this.dashboards = dashboards;
    this.queries = queries;
    this.audit = audit;
  }

  private Users.Account me(Principal p) {
    return users.get(p.getName());
  }

  /** Seule adresse ouverte sans connexion, avec /login. */
  @PostMapping("/signup")
  @ResponseStatus(HttpStatus.CREATED)
  Users.Account signup(@RequestBody Signup body) {
    if (!throttle.signupAllowed()) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de comptes créés : réessayez plus tard.");
    }
    var account = users.create(body.username(), body.name(), body.password());
    throttle.signupDone();
    audit.add(account, "Création de compte", account.name());
    return account;
  }

  @GetMapping("/me")
  Users.Account account(Principal p) {
    return me(p);
  }

  @GetMapping("/directory")
  List<String> directory() {
    return users.directory();
  }

  @GetMapping("/dashboards")
  List<Dashboards.View> dashboards(Principal p) {
    return dashboards.visibleTo(me(p));
  }

  @PostMapping("/dashboards")
  @ResponseStatus(HttpStatus.CREATED)
  Dashboards.Saved create(Principal p, @RequestBody Dashboards.Creation body) {
    return dashboards.create(me(p), body);
  }

  @PutMapping("/dashboards/{id}")
  Dashboards.Saved save(Principal p, @PathVariable String id, @RequestBody Save body) {
    return dashboards.save(me(p), id, body.config(), body.version());
  }

  @DeleteMapping("/dashboards/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal p, @PathVariable String id) {
    dashboards.delete(me(p), id);
  }

  @GetMapping("/dashboards/{id}/versions")
  List<Dashboards.Version> versions(Principal p, @PathVariable String id) {
    return dashboards.versions(me(p), id);
  }

  @PutMapping("/dashboards/{id}/access")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void share(Principal p, @PathVariable String id, @RequestBody Sharing body) {
    dashboards.share(me(p), id, body.access(), body.people());
  }

  @PutMapping("/dashboards/{id}/preference")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void prefer(Principal p, @PathVariable String id, @RequestBody Preference body) {
    dashboards.prefer(me(p), id, body.favorite(), body.folder());
  }

  @PutMapping("/dashboards/{id}/archive")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void archive(Principal p, @PathVariable String id, @RequestBody Archive body) {
    dashboards.archive(me(p), id, body.archived());
  }

  @PostMapping("/dashboards/{id}/views")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void view(Principal p, @PathVariable String id) {
    dashboards.countView(me(p), id);
  }

  @GetMapping("/queries")
  List<? extends JsonNode> queries(Principal p) {
    return queries.visibleTo(me(p));
  }

  @PostMapping("/queries")
  @ResponseStatus(HttpStatus.CREATED)
  void createQuery(Principal p, @RequestBody JsonNode body) {
    queries.create(me(p), body);
  }

  @PutMapping("/queries/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void updateQuery(Principal p, @PathVariable String id, @RequestBody JsonNode body) {
    queries.update(me(p), id, body);
  }

  @DeleteMapping("/queries/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteQuery(Principal p, @PathVariable String id) {
    queries.delete(me(p), id);
  }

  @GetMapping("/notifications")
  List<Dashboards.Notice> notifications(Principal p) {
    return dashboards.notices(me(p));
  }

  @PutMapping("/notifications/seen")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void seen(Principal p) {
    dashboards.noticesSeen(me(p));
  }

  @GetMapping("/audit")
  List<Audit.Entry> audit(Principal p) {
    return audit.visibleTo(me(p));
  }

  @PostMapping("/audit")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void report(Principal p, @RequestBody Event body) {
    if (body.event() == null || !FRONT_EVENTS.contains(body.event())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Événement inconnu.");
    }
    audit.add(me(p), body.event(), Checks.text(body.detail(), 2000));
  }
}
