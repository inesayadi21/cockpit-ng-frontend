package cockpitng;

import java.util.List;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

/** Comptes et annuaire. Dans un vrai projet, l'application hôte les fournirait. */
@Repository
public class Users {

  public record Account(String id, String name, String team, boolean admin) {}

  private final JdbcClient db;
  private final PasswordEncoder encoder;

  Users(JdbcClient db, PasswordEncoder encoder) {
    this.db = db;
    this.encoder = encoder;
  }

  /**
   * Inscription. Un nouveau compte n'est jamais administrateur et n'appartient à aucune équipe :
   * se choisir une équipe donnerait accès à ses tableaux de bord.
   * Le mot de passe n'est jamais gardé tel quel : seule son empreinte BCrypt l'est.
   */
  Account create(String id, String name, String password) {
    if (id == null || !id.matches("[a-z0-9._-]{3,30}")) throw bad("Identifiant invalide.");
    String fullName = Checks.required(name, 80);
    if (fullName.length() < 2) throw bad("Nom trop court.");
    // BCrypt ne lit que les 72 premiers octets : au-delà, la fin du mot de passe ne compterait pas
    if (password == null || password.length() < 8 || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
      throw bad("Mot de passe invalide.");
    }
    // Le nom sert à partager : il ne doit pas reprendre celui d'une personne ou d'une équipe existante
    boolean taken = db.sql("SELECT COUNT(*) FROM app_user WHERE id = ? OR LOWER(name) = LOWER(?) OR LOWER(team) = LOWER(?)")
        .params(id, fullName, fullName).query(Integer.class).single() > 0;
    if (taken) throw new ResponseStatusException(HttpStatus.CONFLICT, "Identifiant ou nom déjà utilisé.");
    try {
      db.sql("INSERT INTO app_user (id, name, team, admin, password_hash) VALUES (?, ?, NULL, FALSE, ?)")
          .params(id, fullName, encoder.encode(password)).update();
    } catch (DuplicateKeyException e) { // deux inscriptions identiques au même instant
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Identifiant ou nom déjà utilisé.");
    }
    return get(id);
  }

  private static ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  public Account get(String id) {
    return db.sql("SELECT id, name, team, admin FROM app_user WHERE id = ?").param(id).query(Account.class).single();
  }

  List<Account> all() {
    return db.sql("SELECT id, name, team, admin FROM app_user ORDER BY name").query(Account.class).list();
  }

  Optional<String> passwordHash(String id) {
    return db.sql("SELECT password_hash FROM app_user WHERE id = ?").param(id).query(String.class).optional();
  }

  /** Noms à qui l'on peut partager : les personnes et les équipes. */
  List<String> directory() {
    return db.sql("SELECT name FROM app_user UNION SELECT team FROM app_user WHERE team IS NOT NULL ORDER BY 1")
        .query(String.class).list();
  }
}
