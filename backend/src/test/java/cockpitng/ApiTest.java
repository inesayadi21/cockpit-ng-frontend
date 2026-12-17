package cockpitng;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** Chaque test part des données de démonstration et est annulé à la fin. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:test", "cockpit.demo.password=secret-de-test"})
@AutoConfigureMockMvc
@Transactional
class ApiTest {

  @Autowired MockMvc mvc;
  @Autowired Throttle throttle;

  /** Les compteurs anti-rafale vivent en mémoire, hors de la base : on les vide entre deux tests. */
  @BeforeEach
  void resetThrottle() {
    throttle.reset();
  }

  private ResultActions as(String who, MockHttpServletRequestBuilder request, String body) throws Exception {
    return mvc.perform(request.with(user(who)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private ResultActions as(String who, MockHttpServletRequestBuilder request) throws Exception {
    return as(who, request, "");
  }

  private static String config(String name, String status, String widgets) {
    return "{\"name\":\"%s\",\"status\":\"%s\",\"filters\":[],\"widgets\":[%s]}".formatted(name, status, widgets);
  }

  private void create(String who, String id, String widgets) throws Exception {
    as(who, post("/api/dashboards"), "{\"id\":\"%s\",\"description\":\"\",\"color\":\"#2563eb\",\"tags\":[],\"config\":%s}"
        .formatted(id, config("Essai", "Publié", widgets))).andExpect(status().isCreated());
  }

  private ResultActions save(String who, String id, int version, String status) throws Exception {
    return as(who, put("/api/dashboards/" + id), "{\"version\":%d,\"config\":%s}".formatted(version, config("Essai " + version, status, "")));
  }

  private ResultActions share(String who, String id, String access, String people) throws Exception {
    return as(who, put("/api/dashboards/" + id + "/access"), "{\"access\":\"%s\",\"people\":[%s]}".formatted(access, people));
  }

  @Test
  void lesReponsesInterdisentScriptsEtCadres() throws Exception {
    as("ines", get("/api/me")).andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
        .andExpect(header().string("X-Content-Type-Options", "nosniff"));
  }

  @Test
  void sansConnexionToutEstFerme() throws Exception {
    mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/dashboards")).andExpect(status().isUnauthorized());
  }

  @Test
  void connexionAvecLeBonMotDePasseSeulement() throws Exception {
    mvc.perform(post("/api/login").with(csrf()).param("username", "ines").param("password", "secret-de-test")).andExpect(status().isNoContent());
    mvc.perform(post("/api/login").with(csrf()).param("username", "ines").param("password", "faux")).andExpect(status().isUnauthorized());
    mvc.perform(post("/api/login").with(csrf()).param("username", "inconnu").param("password", "secret-de-test")).andExpect(status().isUnauthorized());
  }

  private ResultActions signup(String username, String name, String password) throws Exception {
    return mvc.perform(post("/api/signup").with(csrf()).contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"%s\",\"name\":\"%s\",\"password\":\"%s\"}".formatted(username, name, password)));
  }

  @Test
  void unNouveauCompteSeConnecteSansDroitsParticuliers() throws Exception {
    signup("leila", "Leila Mansour", "motdepasse-8").andExpect(status().isCreated())
        .andExpect(jsonPath("$.admin").value(false)).andExpect(jsonPath("$.team").doesNotExist());
    mvc.perform(post("/api/login").with(csrf()).param("username", "leila").param("password", "motdepasse-8")).andExpect(status().isNoContent());
    // Aucun tableau de bord n'est partagé avec elle : elle ne voit que ceux de toute l'organisation
    as("leila", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", containsInAnyOrder("2")));
    as("leila", get("/api/audit")).andExpect(jsonPath("$[0].event").value("Création de compte"));
  }

  @Test
  void uneInscriptionInvalideOuEnDoubleEstRefusee() throws Exception {
    signup("ines", "Autre Ines", "motdepasse-8").andExpect(status().isConflict());
    signup("nouvelle", "ines ayadi", "motdepasse-8").andExpect(status().isConflict());
    // Prendre le nom d'une équipe donnerait accès à ce qui lui est partagé
    signup("nouvelle", "Équipe Finance", "motdepasse-8").andExpect(status().isConflict());
    signup("ab", "Nom Correct", "motdepasse-8").andExpect(status().isBadRequest());
    signup("Majuscules", "Nom Correct", "motdepasse-8").andExpect(status().isBadRequest());
    signup("nouvelle", " ", "motdepasse-8").andExpect(status().isBadRequest());
    signup("nouvelle", "Nom Correct", "court").andExpect(status().isBadRequest());
    signup("nouvelle", "Nom Correct", "x".repeat(73)).andExpect(status().isBadRequest());
    mvc.perform(post("/api/signup").contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"nouvelle\",\"name\":\"Nom\",\"password\":\"motdepasse-8\"}")).andExpect(status().isForbidden());
  }

  @Test
  void sansJetonCsrfRienNeChange() throws Exception {
    mvc.perform(delete("/api/dashboards/2").with(user("ines"))).andExpect(status().isForbidden());
  }

  @Test
  void chacunNeVoitQueCeQuiLuiEstPartage() throws Exception {
    as("ines", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", containsInAnyOrder("1", "2", "3", "4")));
    // 1 est privé, 4 est réservé à Ines, 3 au groupe de sa propriétaire
    as("sonia", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", containsInAnyOrder("2")));
    as("karim", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", containsInAnyOrder("2", "3")));
  }

  @Test
  void lireNeDonnePasLeDroitDeModifier() throws Exception {
    save("sonia", "2", 1, "Publié").andExpect(status().isForbidden());
    as("sonia", delete("/api/dashboards/2")).andExpect(status().isForbidden());
    share("sonia", "2", "Privé", "").andExpect(status().isForbidden());
    save("sonia", "1", 1, "Publié").andExpect(status().isNotFound());
  }

  @Test
  void editionPermetDeModifierMaisPasDePartager() throws Exception {
    share("ines", "2", "Utilisateurs désignés", "{\"name\":\"Karim Jelassi\",\"role\":\"Edition\"}").andExpect(status().isNoContent());
    save("karim", "2", 1, "Publié").andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
    share("karim", "2", "Organisation", "").andExpect(status().isForbidden());
    as("sonia", get("/api/dashboards")).andExpect(jsonPath("$", hasSize(0)));
  }

  @Test
  void unBrouillonResteInvisibleJusquaSaPublication() throws Exception {
    create("ines", "d-1", "");
    share("ines", "d-1", "Organisation", "").andExpect(status().isNoContent());
    as("karim", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", not(hasItem("d-1"))));
    as("karim", get("/api/notifications")).andExpect(jsonPath("$", hasSize(0)));
    save("ines", "d-1", 1, "Publié").andExpect(status().isOk());
    as("karim", get("/api/dashboards")).andExpect(jsonPath("$[*].meta.id", hasItem("d-1")));
    as("karim", get("/api/notifications")).andExpect(jsonPath("$[0].owner").value("Ines Ayadi"));
  }

  @Test
  void retirerLAccesRetireAussiLaNotification() throws Exception {
    share("ines", "3", "Utilisateurs désignés", "{\"name\":\"Équipe Finance\",\"role\":\"Lecture\"}").andExpect(status().isNoContent());
    as("karim", get("/api/notifications")).andExpect(jsonPath("$[*].dashboardId", hasItem("3")));
    share("ines", "3", "Privé", "").andExpect(status().isNoContent());
    as("karim", get("/api/notifications")).andExpect(jsonPath("$", hasSize(0)));
  }

  @Test
  void onNEcrasePasLeTravailDUnAutre() throws Exception {
    save("ines", "2", 1, "Publié").andExpect(status().isOk());
    save("ines", "2", 1, "Publié").andExpect(status().isConflict());
  }

  @Test
  void dixVersionsAuMaximum() throws Exception {
    for (int v = 1; v <= 12; v++) save("ines", "2", v, "Publié").andExpect(status().isOk());
    as("ines", get("/api/dashboards/2/versions")).andExpect(jsonPath("$", hasSize(10))).andExpect(jsonPath("$[0].config.name").value("Essai 11"));
    as("sonia", get("/api/dashboards/2/versions")).andExpect(status().isForbidden());
  }

  @Test
  void uneRequetePriveeNeFuitPas() throws Exception {
    as("ines", post("/api/queries"), "{\"id\":\"q-secrete\",\"name\":\"Salaires\",\"shared\":false,\"sourceIds\":[],\"conditions\":[]}").andExpect(status().isCreated());
    as("karim", get("/api/queries")).andExpect(jsonPath("$[*].id", not(hasItem("q-secrete"))));
    as("karim", put("/api/queries/q-secrete"), "{}").andExpect(status().isNotFound());
    String widget = "{\"id\":\"w1\",\"kind\":\"kpi\",\"queryId\":\"q-secrete\"}";
    as("karim", post("/api/dashboards"), "{\"id\":\"d-2\",\"color\":\"#2563eb\",\"config\":%s}".formatted(config("Vol", "Brouillon", widget)))
        .andExpect(status().isForbidden());
    // Partagée à travers un tableau de bord, elle devient lisible mais pas modifiable
    create("ines", "d-3", widget);
    share("ines", "d-3", "Organisation", "");
    as("ines", put("/api/dashboards/d-3"), "{\"version\":1,\"config\":%s}".formatted(config("Paie", "Publié", widget))).andExpect(status().isOk());
    as("karim", get("/api/queries")).andExpect(jsonPath("$[?(@.id=='q-secrete')].editable").value(false));
    as("karim", delete("/api/queries/q-secrete")).andExpect(status().isForbidden());
  }

  @Test
  void cinqMauvaisMotsDePasseBloquentLIdentifiant() throws Exception {
    for (int i = 0; i < Throttle.MAX_FAILURES; i++) {
      mvc.perform(post("/api/login").with(csrf()).param("username", "karim").param("password", "faux-" + i)).andExpect(status().isUnauthorized());
    }
    // Même le bon mot de passe est refusé pendant le blocage, et la réponse dit combien de temps attendre
    mvc.perform(post("/api/login").with(csrf()).param("username", "Karim").param("password", "secret-de-test"))
        .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
    // Les autres comptes ne sont pas touchés
    mvc.perform(post("/api/login").with(csrf()).param("username", "ines").param("password", "secret-de-test")).andExpect(status().isNoContent());
  }

  @Test
  void uneConnexionReussieRemetLeCompteurAZero() throws Exception {
    for (int i = 0; i < Throttle.MAX_FAILURES - 1; i++) {
      mvc.perform(post("/api/login").with(csrf()).param("username", "sonia").param("password", "faux")).andExpect(status().isUnauthorized());
    }
    mvc.perform(post("/api/login").with(csrf()).param("username", "sonia").param("password", "secret-de-test")).andExpect(status().isNoContent());
    mvc.perform(post("/api/login").with(csrf()).param("username", "sonia").param("password", "faux")).andExpect(status().isUnauthorized());
  }

  @Test
  void lesCreationsDeComptesSontLimitees() throws Exception {
    // Les essais refusés ne comptent pas
    signup("ab", "Nom Correct", "motdepasse-8").andExpect(status().isBadRequest());
    for (int i = 0; i < Throttle.MAX_SIGNUPS; i++) {
      signup("robot-" + i, "Robot " + i, "motdepasse-8").andExpect(status().isCreated());
    }
    signup("robot-x", "Robot X", "motdepasse-8").andExpect(status().isTooManyRequests());
  }

  @Test
  void seuleLAdministratricePartageUneRequete() throws Exception {
    String q = "{\"id\":\"%s\",\"name\":\"Catalogue\",\"shared\":%s,\"sourceIds\":[],\"conditions\":[]}";
    // Un utilisateur ne peut ni publier dans le catalogue partagé, ni y faire passer sa requête privée
    as("karim", post("/api/queries"), q.formatted("q-k", true)).andExpect(status().isForbidden());
    as("karim", post("/api/queries"), q.formatted("q-k", false)).andExpect(status().isCreated());
    as("karim", put("/api/queries/q-k"), q.formatted("q-k", true)).andExpect(status().isForbidden());
    as("ines", get("/api/queries")).andExpect(jsonPath("$[*].id", not(hasItem("q-k"))));
    // L'administratrice, elle, gère le catalogue : tout le monde voit sa requête
    as("sonia", post("/api/queries"), q.formatted("q-s", true)).andExpect(status().isCreated());
    as("ines", get("/api/queries")).andExpect(jsonPath("$[*].id", hasItem("q-s")));
  }

  @Test
  void lesDonneesInvalidesSontRefusees() throws Exception {
    String many = "{\"id\":\"w\",\"kind\":\"kpi\"},".repeat(30) + "{\"id\":\"w\",\"kind\":\"kpi\"}";
    as("ines", put("/api/dashboards/2"), "{\"version\":1,\"config\":%s}".formatted(config("Trop", "Publié", many))).andExpect(status().isBadRequest());
    as("ines", put("/api/dashboards/2"), "{\"version\":1,\"config\":{}}").andExpect(status().isBadRequest());
    as("ines", put("/api/dashboards/2"), "{\"version\":1}").andExpect(status().isBadRequest());
    as("ines", put("/api/dashboards/2"), "pas du json").andExpect(status().isBadRequest());
    share("ines", "2", "Organisation", "{\"name\":\"Personne\",\"role\":\"Lecture\"}").andExpect(status().isBadRequest());
    as("ines", post("/api/audit"), "{\"event\":\"Suppression de tableau de bord\",\"detail\":\"faux\"}").andExpect(status().isBadRequest());
  }

  @Test
  void leJournalGardeLAuteur() throws Exception {
    as("ines", delete("/api/dashboards/3")).andExpect(status().isNoContent());
    as("sonia", get("/api/audit")).andExpect(jsonPath("$[0].event").value("Suppression de tableau de bord")).andExpect(jsonPath("$[0].author").value("Ines Ayadi"));
    as("karim", get("/api/audit")).andExpect(jsonPath("$", hasSize(0)));
  }

  @Test
  void favorisEtDossiersSontPersonnels() throws Exception {
    as("karim", put("/api/dashboards/2/preference"), "{\"favorite\":true,\"folder\":\"Suivi\"}").andExpect(status().isNoContent());
    as("karim", get("/api/dashboards")).andExpect(jsonPath("$[?(@.meta.id=='2')].meta.folder").value("Suivi"));
    as("sonia", get("/api/dashboards")).andExpect(jsonPath("$[0].meta.favorite").value(false));
    as("karim", put("/api/dashboards/2/archive"), "{\"archived\":true}").andExpect(status().isForbidden());
  }
}
