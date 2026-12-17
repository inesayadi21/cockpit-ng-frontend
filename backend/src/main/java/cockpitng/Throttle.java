package cockpitng;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Freine les essais en rafale, qu'aucun humain ne fait :
 * - 5 mots de passe faux de suite pour un identifiant le bloquent 5 minutes, même avec le bon ensuite ;
 * - au plus 10 comptes créés par heure, pour qu'un robot ne puisse pas remplir la base.
 * Les compteurs vivent en mémoire : ils repartent de zéro au redémarrage du serveur.
 */
@Component
class Throttle {

  static final int MAX_FAILURES = 5;
  static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
  static final Duration LOCK = Duration.ofMinutes(5);
  static final int MAX_SIGNUPS = 10;
  static final Duration SIGNUP_WINDOW = Duration.ofHours(1);
  /** Borne la mémoire si un robot essaie des milliers d'identifiants différents. */
  private static final int MAX_TRACKED = 10_000;

  private record Failures(int count, Instant first, Instant lockedUntil) {}

  private final Map<String, Failures> failures = new ConcurrentHashMap<>();
  private final Deque<Instant> signups = new ArrayDeque<>();
  private final Clock clock = Clock.systemUTC();

  /** Secondes à attendre avant de pouvoir réessayer, ou 0 si l'essai est permis. */
  long loginWait(String username) {
    Failures f = failures.get(key(username));
    Instant now = clock.instant();
    if (f == null || f.lockedUntil() == null || !now.isBefore(f.lockedUntil())) return 0;
    return Duration.between(now, f.lockedUntil()).toSeconds() + 1;
  }

  void loginFailed(String username) {
    Instant now = clock.instant();
    if (failures.size() >= MAX_TRACKED) {
      failures.values().removeIf(f -> expired(f, now));
      if (failures.size() >= MAX_TRACKED) failures.clear();
    }
    failures.compute(key(username), (k, f) -> {
      Failures current = f == null || expired(f, now) ? new Failures(0, now, null) : f;
      int count = current.count() + 1;
      return new Failures(count, current.first(), count >= MAX_FAILURES ? now.plus(LOCK) : null);
    });
  }

  void loginSucceeded(String username) {
    failures.remove(key(username));
  }

  synchronized boolean signupAllowed() {
    Instant limit = clock.instant().minus(SIGNUP_WINDOW);
    while (!signups.isEmpty() && signups.peekFirst().isBefore(limit)) signups.pollFirst();
    return signups.size() < MAX_SIGNUPS;
  }

  /** Seuls les comptes vraiment créés comptent : une faute de frappe ne consomme rien. */
  synchronized void signupDone() {
    signups.addLast(clock.instant());
  }

  /** Pour les tests : repartir de compteurs vides. */
  synchronized void reset() {
    failures.clear();
    signups.clear();
  }

  private static boolean expired(Failures f, Instant now) {
    return f.lockedUntil() != null ? !now.isBefore(f.lockedUntil()) : now.isAfter(f.first().plus(FAILURE_WINDOW));
  }

  private static String key(String username) {
    return username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
  }
}
