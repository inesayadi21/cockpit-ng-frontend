package cockpitng;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Comptes et tableaux de bord FICTIFS, les mêmes que dans le front, créés une seule fois. */
@Component
@ConditionalOnProperty("cockpit.demo.enabled")
class DemoData implements ApplicationRunner {

  private static final Logger LOG = LoggerFactory.getLogger(DemoData.class);

  private final JdbcClient db;
  private final JsonMapper json;
  private final PasswordEncoder encoder;
  private String password;

  DemoData(JdbcClient db, JsonMapper json, PasswordEncoder encoder, @Value("${cockpit.demo.password}") String password) {
    this.db = db;
    this.json = json;
    this.encoder = encoder;
    this.password = password;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) throws Exception {
    if (db.sql("SELECT COUNT(*) FROM app_user").query(Integer.class).single() > 0) return;
    // Aucun mot de passe réglé : on en tire un au hasard plutôt que d'en publier un dans le code
    if (password == null || password.isBlank()) {
      byte[] bytes = new byte[6];
      new SecureRandom().nextBytes(bytes);
      password = "demo-" + HexFormat.of().formatHex(bytes);
      LOG.warn("Mot de passe des comptes de démonstration (affiché une seule fois) : {}", password);
    }

    user("ines", "Ines Ayadi", "Équipe Finance", false);
    user("karim", "Karim Jelassi", "Équipe Finance", false);
    user("sonia", "Sonia Ben Youssef", null, true);
    user("trabelsi", "Dr. Trabelsi", "Cabinet dentaire", false);

    JsonNode demo;
    try (var file = new ClassPathResource("demo/demo.json").getInputStream()) {
      demo = json.readTree(file);
    }
    var now = OffsetDateTime.now();
    for (JsonNode q : demo.path("queries")) {
      // Les requêtes partagées appartiennent à l'administratrice, qui gère le catalogue (cahier §2.2)
      boolean shared = q.path("shared").asBoolean();
      db.sql("INSERT INTO data_query (id, owner_id, name, shared, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
          .params(q.path("id").asString(), shared ? "sonia" : "ines", q.path("name").asString(), shared, json.writeValueAsString(q), now)
          .update();
    }
    for (JsonNode d : demo.path("dashboards")) {
      String id = d.path("id").asString();
      boolean mine = !d.path("shared").asBoolean();
      db.sql("""
              INSERT INTO dashboard (id, owner_id, name, description, color, tags, access, status, config, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
          .params(id, mine ? "ines" : "trabelsi", d.path("name").asString(), d.path("description").asString(),
              d.path("color").asString(), json.writeValueAsString(d.path("tags")), d.path("access").asString(),
              d.path("config").path("status").asString(), json.writeValueAsString(d.path("config")),
              now.minusDays(d.path("createdDaysAgo").asInt()), now.minusDays(d.path("updatedDaysAgo").asInt()))
          .update();
      if (!mine) {
        db.sql("INSERT INTO dashboard_share (dashboard_id, name, can_edit) VALUES (?, 'Ines Ayadi', FALSE)").param(id).update();
      }
      if (d.path("favorite").asBoolean()) {
        db.sql("INSERT INTO dashboard_preference (dashboard_id, user_id, favorite) VALUES (?, 'ines', TRUE)").param(id).update();
      }
    }
  }

  private void user(String id, String name, String team, boolean admin) {
    db.sql("INSERT INTO app_user (id, name, team, admin, password_hash) VALUES (?, ?, ?, ?, ?)")
        .params(id, name, team, admin, encoder.encode(password)).update();
  }
}
