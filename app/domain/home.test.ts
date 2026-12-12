import { describe, expect, test } from "vitest";
import {
  dateOfMs,
  dayHeading,
  dayRelation,
  ddmm,
  headDate,
  isSessionActive,
  msToNextMidnight,
  sessionProgress,
  startedLabel,
} from "./home.ts";

describe("home", () => {
  test("isSessionActive : une séance finie n'est plus en cours", () => {
    expect(isSessionActive(null)).toBe(false);
    expect(isSessionActive({ plan: [1, 2], state: { finished: false, stepIndex: 1 } })).toBe(true);
    expect(isSessionActive({ plan: [1, 2], state: { finished: true, stepIndex: 1 } })).toBe(false);
    // Fin atteinte (écran de fin), pas encore `finished` : plus « en cours ».
    expect(isSessionActive({ plan: [1, 2], state: { finished: false, stepIndex: 2 } })).toBe(false);
  });

  test("msToNextMidnight : jusqu'au minuit local suivant", () => {
    expect(msToNextMidnight(new Date(2026, 10, 9, 23, 30).getTime())).toBe(30 * 60_000);
  });

  test("ddmm", () => expect(ddmm("2026-11-02")).toBe("02/11"));

  test("dayHeading : Aujourd'hui ou jour + numéro", () => {
    expect(dayHeading("2026-11-25", "2026-11-25")).toBe("Aujourd'hui");
    expect(dayHeading("2026-11-25", "2026-11-23")).toBe("Mercredi 25");
  });

  test("dateOfMs : date locale", () => {
    expect(dateOfMs(new Date(2026, 10, 9, 23, 30).getTime())).toBe("2026-11-09");
  });

  test("sessionProgress : étape courante bornée au plan", () => {
    expect(sessionProgress(3, 12)).toBe("étape 4/12");
    expect(sessionProgress(12, 12)).toBe("étape 12/12");
    expect(sessionProgress(0, 0)).toBe("étape 0/0");
  });

  test("startedLabel : hier si la date est antérieure", () => {
    expect(startedLabel("2026-11-09", "2026-11-10")).toBe("commencée hier");
    expect(startedLabel("2026-11-05", "2026-11-10")).toBe("commencée le 05/11");
    expect(startedLabel("2026-11-10", "2026-11-10")).toBeNull();
  });
});

describe("dayRelation", () => {
  test("hier, demain, sinon passé ou à venir", () => {
    expect(dayRelation("2026-12-02", "2026-12-02")).toBe("Aujourd'hui");
    expect(dayRelation("2026-12-01", "2026-12-02")).toBe("Hier");
    expect(dayRelation("2026-12-03", "2026-12-02")).toBe("Demain");
    expect(dayRelation("2026-11-20", "2026-12-02")).toBe("Jour passé");
    expect(dayRelation("2027-01-04", "2026-12-02")).toBe("Jour à venir");
  });
});

describe("headDate", () => {
  test("date entière si elle tient sur une ligne, mois abrégé sinon", () => {
    expect(headDate("2026-12-07")).toBe("Lundi 7 décembre");
    expect(headDate("2026-11-23")).toBe("Lundi 23 novembre");
    expect(headDate("2026-09-30")).toBe("Mercredi 30 sept.");
    expect(headDate("2026-12-12")).toBe("Samedi 12 déc.");
    expect(headDate("2026-05-31")).toBe("Dimanche 31 mai");
  });
});
