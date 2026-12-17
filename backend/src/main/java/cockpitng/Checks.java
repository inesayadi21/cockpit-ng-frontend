package cockpitng;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Contrôles de ce que le navigateur envoie. */
final class Checks {
  private Checks() {}

  static String id(String value) {
    if (value == null || !value.matches("[A-Za-z0-9-]{1,64}")) throw bad("Identifiant invalide.");
    return value;
  }

  static String text(String value, int max) {
    String text = value == null ? "" : value.strip();
    if (text.length() > max) throw bad("Texte trop long.");
    return text;
  }

  static String required(String value, int max) {
    String text = text(value, max);
    if (text.isEmpty()) throw bad("Un nom est obligatoire.");
    return text;
  }

  private static ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }
}
