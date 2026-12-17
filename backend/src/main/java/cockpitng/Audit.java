package cockpitng;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Journal d'audit (cahier §11.3) : écrit par le serveur, jamais modifiable depuis le navigateur. */
@Repository
public class Audit {

  public record Entry(String event, String detail, String author, OffsetDateTime at) {}

  private final JdbcClient db;

  Audit(JdbcClient db) {
    this.db = db;
  }

  void add(Users.Account author, String event, String detail) {
    db.sql("INSERT INTO audit_event (user_id, event, detail, at) VALUES (?, ?, ?, ?)")
        .params(author.id(), event, detail.substring(0, Math.min(detail.length(), 2000)), OffsetDateTime.now())
        .update();
  }

  /** Un administrateur voit tout ; les autres, leurs propres actions. */
  List<Entry> visibleTo(Users.Account user) {
    return db.sql("""
            SELECT a.event, a.detail, u.name AS author, a.at
            FROM audit_event a JOIN app_user u ON u.id = a.user_id
            WHERE a.user_id = ? OR ? ORDER BY a.id DESC LIMIT 200""")
        .params(user.id(), user.admin()).query(Entry.class).list();
  }
}
