"""Export unique des scripts sport du vault vers du JSON (stdout), pour `pnpm migrate`.

Usage : python3 -I app/migrate/export_vault.py <dossier-sport>

Le dossier passé en argument est ajouté à `sys.path` ; `picto.dose` et `picto.dose_ou` sont
remplacés avant `import exos` pour récupérer les arguments d'origine en plus du texte rendu.
"""

import json
import sys


def _plain(value):
    """Tuples → listes, récursivement."""
    if isinstance(value, (list, tuple)):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    return value


def _render(rendered):
    main, extra = rendered
    return " · ".join(part for part in [main, *extra] if part)


def _patch_picto(picto):
    real_dose, real_dose_ou = picto.dose, picto.dose_ou

    def dose(**kw):
        return {"kw": _plain(kw), "text": _render(real_dose(**kw)), "_raw": real_dose(**kw)}

    def dose_ou(a, b):
        text = _render(real_dose_ou(a["_raw"], b["_raw"]))
        return {"kw": a["kw"], "text": text, "alt": b["kw"]}

    picto.dose, picto.dose_ou = dose, dose_ou


def _exo(e, types):
    d = e.get("dose") or {}
    dose = {"kw": d.get("kw", {}), "text": d.get("text", "")}
    if "alt" in d:
        dose["alt"] = d["alt"]
    return {
        "slug": e["slug"],
        "name": e["name"],
        "type": types.get(e["slug"]),
        "cues": list(e.get("cues") or ([e["cue"]] if e.get("cue") else [])),
        "labels": [f[0] for f in e.get("frames", [])],
        "dose": dose,
    }


def _seance(s):
    return {
        "key": s["key"],
        "title": s["title"],
        "days": list(s.get("days") or []),
        "when": s.get("when", ""),
        "note": s.get("note", ""),
        "phases": [
            {
                "title": title,
                "subtitle": subtitle,
                "steps": [
                    {
                        "slug": st.get("slug"),
                        "label": st["label"],
                        "detail": st.get("detail", ""),
                        "days": st.get("days"),
                    }
                    for st in steps
                ],
            }
            for title, subtitle, steps in s["phases"]
        ],
    }


def main(folder):
    sys.path.insert(0, folder)
    import picto

    _patch_picto(picto)
    import exos
    import catalogue
    import seances

    types = {slug: cat for cat, slugs in catalogue.CATEGORIES.items() for slug in slugs}
    out = {
        "exos": [_exo(e, types) for e in exos.EXOS],
        "seances": [_seance(s) for s in seances.SEANCES],
        "week": _plain(seances.WEEK),
        "rules": _plain(seances.RULES),
    }
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
    sys.stdout.write("\n")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage : export_vault.py <dossier-sport>")
    main(sys.argv[1])
