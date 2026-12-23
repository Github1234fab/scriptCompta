# Retours de test et points d'amélioration

1. **Doublon détecté par la modale (bouton point d’exclamation) :** On peut accéder au doublon en cliquant sur l’opération dans la modale, génial ! Mais une fois l’accès au doublon, on ne peut pas en supprimer un des deux (sauf erreur de ma part bien sûr).
2. **Guide dans le header :** Le comportement du guide est foireux, mais ça ne sert à rien de s'épancher plus sur le problème. On peut supprimer le guide en haut dans le header, il ne sert à rien à part polluer la vue et surcharger cognitivement le user.
3. **Suppression de structure :** C'est OK. Seul petit bémol, on voit l'identifiant : `Identifiant : entity_1795696258767`. Est-ce qu’on laisse ça affiché ou on le masque ?
4. **Déconnexion de compte :** La modale Tito reste active après la déconnexion.
5. **Formulaire nouvelle structure :** OK.
6. **Affichage :** Libellé long, non réduit.
7. **Réflexion (Onboarding) :** L’écran d’onboarding propose 4 cards, mais on a 6 onglets. Que penses-tu de proposer 2 cartes de plus : **Opérations** et **Exports** ?
8. **Import de relevés bancaires :** La validation d’une opération du lot à vérifier, qui est similaire à une autre concernant le libellé mais qui n’a pas le même montant, doit aboutir à la suggestion des autres opérations qui ont le même libellé, pour pouvoir valider toutes les opérations d’un coup au même compte. Mais ça ne fonctionne pas ?
9. **Icône Documents :** On a une icône de balance pour les documents, mettons une icône de document, ce sera plus clair.
10. **Problème d’export (URSSAF & Livre de recettes/dépenses) :** Problème d’export sur le récapitulatif pour ma déclaration URSSAF. La colonne de montant a des artefacts sur les chiffres. Même problème sur le livre de recettes et dépenses pour la profession libérale.

---

## Réponses & suite donnée (22/12/2026)

| # | Point | Statut | Détail |
|---|---|---|---|
| 1 | Doublon : supprimer un des deux | ✅ fait | Nouveau bouton **« Supprimer »** (corbeille rouge) sur chaque carte « À classer » et « Opérations », avec confirmation. Le relevé bancaire d’origine n’est pas modifié ; l’action est **annulable** via « Annuler la dernière action ». |
| 2 | Guide dans le header | ✅ fait | Le bouton ON/OFF du guide est **retiré du header** (imports nettoyés). Tito reste actif en permanence : panneau = guide + notifications. |
| 3 | Identifiant dans la modale de suppression | ✅ fait | La ligne `Identifiant : entity_…` est **masquée** (et son style supprimé). |
| 4 | Tito reste après déconnexion | ✅ fait | `<TitoCompanion />` n’est plus rendu que si l’utilisateur est connecté et hors premier lancement. |
| 5 | Formulaire nouvelle structure | ✔️ | Rien à corriger. |
| 6 | Libellé long non réduit | ✅ fait | Le libellé est **tronqué sur 1 ligne avec « … »** dans les cartes (À classer + Opérations) ; texte complet au survol (`title`). |
| 7 | Onboarding : 4 → 6 cartes | ✅ fait (5 cartes) | Ajout de la carte **« Opérations classées »** ; « Mes documents » devient **« Documents & exports »**. Les 6 onglets = Accueil (le hub lui-même) + 5 tuiles. Grille adaptée (desktop auto-fit, mobile 2×3). |
| 8 | Similaires sur les lots (montants différents) | ✅ fait | `trouverOpérationsSimilaires` accepte désormais les **opérations « lot »** : valider une REMISE/BATCH propose les autres lots de **même libellé** (montants différents compris) pour tout valider au même compte en un clic. |
| 9 | Icône Documents | ✅ fait | `fa-scale-balanced` → **`fa-file-lines`** dans le menu latéral et la barre du bas. |
| 10 | Artefacts sur les montants (URSSAF, livre recettes/dépenses) | ✅ fait (à confirmer) | Tous les exports « humains » passent au **format français** : **virgule décimale**, zéros « 0,00 », **BOM UTF-8** (accents et € corrects dans Excel), montants du récap URSSAF sans « EUR » collé (unités dans le libellé). Le **FEC** garde son format technique (point décimal). ⚠️ Si les artefacts persistent, envoyer une capture de la cellule concernée. |
