// =========================================================
// MONGONGO WAY — application web
// Conçue et développée par Ingénieur Van MUFWAR
// =========================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://desvlycyywffuccfgkhr.supabase.co';
const SUPABASE_CLE = 'sb_publishable_up74FXoWpjmiiOPVEtcFAw_uLa8-R-Y';
const DOMAINE_TEL = 'tel.mongongoway.app'; // le téléphone sert d'identifiant
const CACHE_HORS_LIGNE = 'mongongo-hors-ligne';

const sb = createClient(SUPABASE_URL, SUPABASE_CLE);

const GENRES = ['Louange', 'Adoration', 'Gospel urbain', 'Chorale', 'Rumba gospel', 'Instrumental', 'Playback', 'Autre'];
const STATUTS_TITRE = {
  brouillon: 'Brouillon',
  en_attente_paiement: 'Envoyé — en attente',
  en_validation: 'En validation',
  publie: 'Publié',
  refuse: 'Refusé'
};
const STATUTS_ARTISTE = { en_attente: 'En attente de validation', valide: 'Validé', refuse: 'Refusé', suspendu: 'Suspendu' };

// ---------- État ----------
const etat = {
  session: null,
  profil: null,
  artiste: null,
  tarifs: {},
  enCours: null,     // titre en lecture
  file: [],          // liste affichée (pour passer au suivant)
  catalogue: [],     // tous les titres publiés (lecture aléatoire)
  historique: [],    // titres déjà joués (bouton précédent)
  finAbo: null       // fin de l'abonnement en cours
};
// L'administrateur a toujours accès à tout (écoute dans l'ordre, albums, clips à la suite, téléchargements)
const estAbonne = () => estAdmin() || (!!etat.finAbo && new Date(etat.finAbo) > new Date());
const FORMULES = {
  trimestriel: { nom: '3 mois', cle: 'abonnement_trimestriel', defaut: 15 },
  annuel: { nom: '1 an', cle: 'abonnement_annuel', defaut: 25 }
};
const prixFormule = (f) => Number(etat.tarifs[FORMULES[f].cle]?.montant ?? FORMULES[f].defaut);

// ---------- Outils ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const vue = $('#vue');
// Version Google Play (application Android) : les achats numériques n'y sont pas proposés (règles de Google Play).
// L'application Android s'ouvre sur « ?source=play » ; on retient ce mode pendant toute la séance.
const MODE_PLAY = (() => {
  try {
    if (new URLSearchParams(location.search).get('source') === 'play' || document.referrer.startsWith('android-app://io.github.van86hub.mongongoway')) sessionStorage.setItem('mw-play', '1');
    return sessionStorage.getItem('mw-play') === '1';
  } catch (_) { return false; }
})();
if (MODE_PLAY) document.documentElement.classList.add('mode-play');
function achatIndisponible() {
  ouvrirModale(`<div class="quitter-app"><div class="quitter-icone">ⓘ</div>
    <h2 style="margin:6px 0 4px">Non disponible dans l'application Android</h2>
    <p class="doux petit" style="margin:0 0 16px">Les achats, abonnements, formules et dons ne sont pas proposés dans cette version de MongongoWay. Si vous en avez déjà un, il reste actif ici.</p>
    <button class="btn plein" data-fermer>J'ai compris</button></div>`);
}

function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function toast(msg, erreur = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('erreur', erreur);
  t.classList.add('visible');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('visible'), 3200);
}
function erreur(e) {
  console.error(e);
  const m = e?.message || String(e);
  const traductions = {
    'Invalid login credentials': 'Numéro ou mot de passe incorrect.',
    'User already registered': 'Ce numéro a déjà un compte. Connectez-vous.',
    'Password should be at least 6 characters': 'Le mot de passe doit avoir au moins 6 caractères.',
    'Email not confirmed': 'Compte pas encore activé. Contactez l\'administrateur.',
    'Failed to fetch': 'Pas de connexion internet.'
  };
  const cle = Object.keys(traductions).find((k) => m.includes(k));
  toast(cle ? traductions[cle] : m, true);
}
function chargement(msg = 'Chargement…') { vue.innerHTML = `<div class="chargement">${esc(msg)}</div>`; }
function montant(v, devise = 'USD') {
  const n = Number(v || 0);
  return devise === 'USD' ? `${n.toFixed(2).replace('.', ',')} $` : `${Math.round(n).toLocaleString('fr-FR')} FC`;
}
function duree(sec) {
  if (!sec || !isFinite(sec)) return '';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function dateCourte(d) {
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function urlPochette(path) {
  if (!path) return '';
  return sb.storage.from('pochettes').getPublicUrl(path).data.publicUrl;
}
// Photo de profil (ou initiale si pas de photo)
const urlPhotoProfil = (path) => (path ? sb.storage.from('avatars').getPublicUrl(path).data.publicUrl : '');
function avatar(nom, photo, classe = 'avatar petit-avatar', lien = null) {
  const u = urlPhotoProfil(photo);
  const a = `<div class="${classe}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : esc((nom || '?').trim().charAt(0).toUpperCase())}</div>`;
  const g = lien ? pagesSpeciales.get(lien) : null;
  const avecBadge = g ? `<span class="avec-badge-page">${a}${badgePage(g)}</span>` : a;
  return lien ? `<a class="lien-avatar" href="#/membre/${lien}" title="Voir le profil">${avecBadge}</a>` : avecBadge;
}
// ---------- Pages Artiste (⭐ dorée) et Dirigeant (👑) ----------
let pagesSpeciales = new Map();   // profil → 'artiste' | 'dirigeant'
// 🎨 Secteurs artistiques : un artiste peut en avoir plusieurs (musicien et comédien, par exemple)
const SECTEURS_ARTISTE = {
  chanteur: '🎤 Chanteur·se', instrumentiste: '🎸 Instrumentiste', compositeur: '🎼 Compositeur·rice', producteur: '🎧 Producteur·rice / son',
  comedien: '🎭 Comédien·ne (théâtre)', acteur: '🎬 Acteur·rice (cinéma, séries)', videaste: '📹 Vidéaste / réalisateur·rice', danseur: '💃 Danseur·se / chorégraphe',
  poete: '🖋 Poète / slameur·se', humoriste: '😄 Humoriste', peintre: '🎨 Peintre / dessinateur·rice', photographe: '📷 Photographe',
  ecrivain: '✍️ Écrivain·e / auteur·rice', animateur: '🎙 Animateur·rice / présentateur·rice', styliste: '🧵 Styliste / mode', autre: '✨ Autre' };
async function remplirSecteurs(racine = document) {
  for (const z of $$('[data-secteurs]', racine)) {
    const id = z.dataset.secteurs, moi = id === etat.session?.user.id, gestion = estAdmin() || estModerateur();
    const [{ data: l }, { data: artiste }] = await Promise.all([
      sb.from('artistes_secteurs').select('secteur, precision').eq('profil_id', id), sb.rpc('est_artiste', { p: id })]);
    const liste = l || [];
    if (!artiste && !liste.length) { z.innerHTML = ''; continue; }
    const nom = $('h1')?.textContent || '';
    z.innerHTML = `${liste.map((x) => `<span class="secteur-puce">${esc(x.secteur === 'autre' && x.precision ? '✨ ' + x.precision : SECTEURS_ARTISTE[x.secteur])}</span>`).join('')}
      ${moi || gestion ? `<button class="lien-bouton petit" data-choisir-secteurs="${id}">${liste.length ? '✏️ Secteurs' : '🎨 Indiquer ' + (moi ? 'mes secteurs artistiques' : 'ses secteurs artistiques')}</button>` : ''}`;
    z.querySelector('[data-choisir-secteurs]')?.addEventListener('click', () => choisirSecteurs(id, nom, () => remplirSecteurs(racine)));
  }
}
async function choisirSecteurs(id, nom = '', apres = null) {
  const { data: l } = await sb.from('artistes_secteurs').select('secteur, precision').eq('profil_id', id);
  const choisis = new Set((l || []).map((x) => x.secteur)), autre = (l || []).find((x) => x.secteur === 'autre')?.precision || '';
  const moi = id === etat.session.user.id;
  ouvrirModale(`<h2 style="margin-top:0">🎨 Secteurs artistiques</h2>
    <p class="doux petit" style="margin-top:0">${moi ? 'Dans quel(s) domaine(s) êtes-vous artiste ?' : `Dans quel(s) domaine(s) ${esc(nom || 'ce membre')} est-il artiste ?`} Cochez-en autant que nécessaire.</p>
    <div class="secteurs-choix">${Object.entries(SECTEURS_ARTISTE).map(([k, t]) => `<label class="${choisis.has(k) ? 'actif' : ''}"><input type="checkbox" value="${k}" ${choisis.has(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
    <input id="sec-autre" maxlength="60" placeholder="Précisez « Autre » (ex. : sculpteur, DJ…)" value="${esc(autre)}" ${choisis.has('autre') ? '' : 'hidden'} style="margin-top:8px">
    <button class="btn plein" id="sec-ok" style="margin-top:12px">Enregistrer</button>
    <button class="btn secondaire plein" style="margin-top:8px" data-fermer>Annuler</button>`);
  $$('.secteurs-choix input').forEach((c) => c.onchange = () => { c.parentElement.classList.toggle('actif', c.checked); if (c.value === 'autre') $('#sec-autre').hidden = !c.checked; });
  $('#sec-ok').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const sel = $$('.secteurs-choix input:checked').map((c) => c.value);
    if (!sel.length) { b.disabled = false; return toast('Cochez au moins un secteur.', true); }
    const prec = $('#sec-autre').value.trim() || null;
    const { error: e1 } = await sb.from('artistes_secteurs').delete().eq('profil_id', id).not('secteur', 'in', `(${sel.join(',')})`);
    if (e1) { b.disabled = false; return erreur(e1); }
    const { error: e2 } = await sb.from('artistes_secteurs').upsert(sel.map((k) => ({ profil_id: id, secteur: k, precision: k === 'autre' ? prec : null })));
    if (e2) { b.disabled = false; return erreur(e2); }
    fermerModale(); toast('✓ Secteurs artistiques enregistrés.');
    if (apres) apres(); else remplirSecteurs();
  };
}
// Les zones « secteurs » se remplissent dès qu'une page de profil s'affiche
new MutationObserver(() => { if (vue.querySelector('[data-secteurs]:empty')) remplirSecteurs(vue); }).observe(vue, { childList: true });
async function chargerPagesSpeciales() {
  const { data } = await sb.from('pages_speciales').select('profil_id, genre');
  pagesSpeciales = new Map((data || []).map((x) => [x.profil_id, x.genre]));
  return pagesSpeciales;
}
const badgePage = (g) => g === 'artiste' ? '<span class="badge-page artiste" title="Page Artiste">★</span>' : g === 'dirigeant' ? '<span class="badge-page dirigeant" title="Dirigeant">👑</span>' : '';
const NOM_PAGE = { artiste: 'Artiste', dirigeant: 'Dirigeant' };
// Peut écrire ou appeler directement : la page elle-même, l'administration
const contactDirectPermis = (cible) => !pagesSpeciales.get(cible) || estAdmin() || estModerateur() || !!pagesSpeciales.get(etat.session?.user.id);
// ---------- Bloquer et signaler (règles de Google Play pour les contenus des membres) ----------
let mesBlocages = new Set();
async function chargerMesBlocages() {
  if (!etat.session) return mesBlocages;
  const { data } = await sb.from('blocages').select('bloque_id').eq('profil_id', etat.session.user.id);
  mesBlocages = new Set((data || []).map((x) => x.bloque_id));
  return mesBlocages;
}
async function basculerBlocage(id, nom, apres) {
  const uid = etat.session.user.id;
  if (mesBlocages.has(id)) {
    const { error } = await sb.from('blocages').delete().eq('profil_id', uid).eq('bloque_id', id);
    if (error) return erreur(error);
    mesBlocages.delete(id); toast(`${nom || 'Ce membre'} est débloqué.`); return apres?.();
  }
  ouvrirModale(`<h2 style="margin-top:0">🚫 Bloquer ${esc(nom || 'ce membre')} ?</h2>
    <p class="doux petit">Vous ne verrez plus ses publications. Il (elle) ne pourra plus vous écrire ni vous appeler. Il (elle) n'est pas prévenu(e). Vous pourrez le (la) débloquer à tout moment depuis Profil → Membres bloqués.</p>
    <button class="btn danger plein" id="ok-bloquer">Bloquer</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#ok-bloquer').onclick = async () => {
    const { error } = await sb.from('blocages').insert({ profil_id: uid, bloque_id: id });
    if (error && error.code !== '23505') return erreur(error);
    mesBlocages.add(id); fermerModale(); toast(`${nom || 'Ce membre'} est bloqué.`); apres?.();
  };
}
const MOTIFS_SIGNALEMENT = { inapproprie: 'Contenu choquant ou inapproprié', harcelement: 'Harcèlement, insultes ou menaces', arnaque: 'Arnaque ou fausse annonce', faux_profil: 'Faux profil ou usurpation', droits_auteur: 'Musique ou image volée (droits d\'auteur)', autre: 'Autre raison' };
function signaler(cible, quoi = 'ce contenu') {
  ouvrirModale(`<h2 style="margin-top:0">⚑ Signaler ${esc(quoi)}</h2>
    <p class="doux petit">Votre signalement est envoyé à l'administrateur, qui l'examinera. La personne signalée ne sait pas qui l'a signalée.</p>
    ${Object.entries(MOTIFS_SIGNALEMENT).map(([k, l], i) => `<label class="ligne-radio"><input type="radio" name="motif-sig" value="${k}" ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}
    <label for="sig-details">Précisions (facultatif)</label>
    <textarea id="sig-details" rows="3" maxlength="500" placeholder="Expliquez ce qui ne va pas…"></textarea>
    <button class="btn plein" id="ok-signaler" style="margin-top:12px">Envoyer le signalement</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#ok-signaler').onclick = async () => {
    const b = $('#ok-signaler'); b.disabled = true;
    const { error } = await sb.from('signalements').insert({ auteur_id: etat.session.user.id, motif: $('input[name="motif-sig"]:checked').value, details: $('#sig-details').value.trim() || null, ...cible });
    if (error) { b.disabled = false; return erreur(error); }
    fermerModale(); toast('✓ Merci, votre signalement a été envoyé à l\'administrateur.');
  };
}
// Boutons « Signaler » des cartes (publications, annonces) : un seul écouteur pour toute l'application
document.addEventListener('click', (e) => {
  const sp = e.target.closest('[data-signaler-pub]');
  if (sp) { e.preventDefault(); e.stopPropagation(); return signaler({ publication_id: sp.dataset.signalerPub, cible_profil_id: sp.dataset.auteur || null }, 'cette publication'); }
  const sa = e.target.closest('[data-signaler-annonce]');
  if (sa) { e.preventDefault(); e.stopPropagation(); return signaler({ annonce_id: sa.dataset.signalerAnnonce, cible_profil_id: sa.dataset.auteur || null }, 'cette annonce'); }
}, true);
const TYPES_PAIEMENT = { billet: '🎟 Billet', telechargement: '⬇ Téléchargement', abonnement: '⭐ Abonnement Premium', soutien: '♥ Soutien', depot: '📤 Frais de dépôt', don: '💝 Don aux développeurs' };
const OPERATEURS = { mpesa: 'M-Pesa', orange_money: 'Orange Money', airtel_money: 'Airtel Money' };
function detailPaiement(x) {
  return [TYPES_PAIEMENT[x.type] || x.type,
    x.type === 'billet' ? `${esc(x.publications?.evt_titre || 'Événement')}${x.categories_billets?.nom ? ' · ' + esc(x.categories_billets.nom) : ''} × ${x.quantite || 1}` : '',
    x.type === 'telechargement' ? `${esc(x.titres?.titre || 'Titre')} (${x.format === 'video' ? 'vidéo' : 'audio'})` : '',
    x.type === 'abonnement' ? (x.formule === 'annuel' ? '1 an' : '3 mois') : '',
    x.type === 'soutien' ? esc(x.artistes?.nom_scene || 'Artiste') : ''].filter(Boolean).join(' · ');
}
const SELECT_PAIEMENT = '*, publications(evt_titre), categories_billets(nom), titres(titre), artistes(nom_scene)';
async function vueMesPaiements() {
  chargement();
  const { data, error } = await sb.from('paiements').select(SELECT_PAIEMENT).eq('profil_id', etat.session.user.id).order('cree_le', { ascending: false }).limit(50);
  if (error) throw error;
  const badge = (x) => x.statut === 'reussi' ? '<span class="badge publie">Payé · activé</span>' : x.statut === 'en_attente' ? '<span class="badge en_attente">En attente de l\'appel de l\'administrateur</span>'
    : `<span class="badge refuse">${x.motif_refus === 'Annulé par le membre' ? 'Annulé' : 'Non validé'}</span>`;
  vue.innerHTML = `<h1>Mes paiements</h1>
    <p class="doux petit">Vos demandes de paiement Mobile Money. L'administrateur vous appelle pour encaisser ; dès réception, ce que vous avez payé est activé.</p>
    <div id="liste-paiements">${(data || []).map((x) => `<div class="carte">
      <b>${detailPaiement(x)}</b> · <b style="color:var(--or)">${montant(x.montant, x.devise)}</b>
      <div class="doux petit">${OPERATEURS[x.operateur] || ''} · demandé ${momentPrecis(x.cree_le)}${x.motif_refus && x.motif_refus !== 'Annulé par le membre' ? ' · motif : ' + esc(x.motif_refus) : ''}</div>
      <div class="boutons" style="margin-top:8px">${badge(x)}${x.statut === 'en_attente' ? `<button class="btn secondaire petit" data-annuler-paie="${x.id}">Annuler ma demande</button>` : ''}</div>
    </div>`).join('') || '<div class="vide"><span class="grand">💰</span>Aucune demande de paiement.</div>'}</div>`;
  $('#liste-paiements').onclick = async (e) => {
    const b = e.target.closest('[data-annuler-paie]'); if (!b) return;
    if (!confirm('Annuler cette demande de paiement ?')) return;
    b.disabled = true;
    const { error: e2 } = await sb.rpc('annuler_mon_paiement', { p_id: b.dataset.annulerPaie });
    if (e2) { b.disabled = false; return erreur(e2); }
    toast('Demande annulée.'); vueMesPaiements();
  };
}
async function vueBloques() {
  chargement();
  const { data, error } = await sb.from('blocages').select('bloque_id, cree_le, profils!bloque_id(nom_complet, photo_path)').eq('profil_id', etat.session.user.id).order('cree_le', { ascending: false });
  if (error) throw error;
  vue.innerHTML = `<h1>Membres bloqués</h1>
    <p class="doux petit">Ils ne peuvent plus vous écrire ni vous appeler, et vous ne voyez plus leurs publications.</p>
    <div class="carte" id="liste-bloques">${(data || []).map((b) => `<div class="ligne-priorite">${avatar(b.profils?.nom_complet, b.profils?.photo_path)}<span style="flex:1;min-width:0"><b>${esc(b.profils?.nom_complet || 'Membre')}</b><div class="doux petit">bloqué ${momentPrecis(b.cree_le)}</div></span><button class="btn secondaire petit" data-debloquer="${b.bloque_id}" data-nom="${esc(b.profils?.nom_complet || '')}">Débloquer</button></div>`).join('') || '<p class="doux petit">Vous n\'avez bloqué personne.</p>'}</div>`;
  $('#liste-bloques').onclick = (e) => {
    const b = e.target.closest('[data-debloquer]'); if (!b) return;
    mesBlocages.add(b.dataset.debloquer);
    basculerBlocage(b.dataset.debloquer, b.dataset.nom, vueBloques);
  };
}
// Affichage en lecture seule (page d'un membre) : pas de boutons Modifier / Supprimer
let lectureSeule = false;
// Mes priorités (personnes que j'ai choisies) : leurs actualités passent en premier
let mesPriorites = new Set();
async function chargerMesPriorites() {
  if (!etat.session) return mesPriorites;
  const { data } = await sb.from('priorites').select('cible_id').eq('profil_id', etat.session.user.id);
  mesPriorites = new Set((data || []).map((x) => x.cible_id));
  return mesPriorites;
}
function imgPochette(path, classe = 'pochette') {
  const u = urlPochette(path);
  return u ? `<img class="${classe}" src="${esc(u)}" alt="" loading="lazy">` : `<div class="${classe}"></div>`;
}
// Indicatifs téléphoniques (RD Congo par défaut)
const INDICATIFS = [
  ['243', '🇨🇩', 'RD Congo'], ['242', '🇨🇬', 'Congo-Brazzaville'], ['244', '🇦🇴', 'Angola'], ['257', '🇧🇮', 'Burundi'], ['250', '🇷🇼', 'Rwanda'],
  ['256', '🇺🇬', 'Ouganda'], ['255', '🇹🇿', 'Tanzanie'], ['260', '🇿🇲', 'Zambie'], ['254', '🇰🇪', 'Kenya'], ['237', '🇨🇲', 'Cameroun'],
  ['241', '🇬🇦', 'Gabon'], ['236', '🇨🇫', 'Centrafrique'], ['235', '🇹🇩', 'Tchad'], ['225', '🇨🇮', "Côte d'Ivoire"], ['221', '🇸🇳', 'Sénégal'],
  ['223', '🇲🇱', 'Mali'], ['226', '🇧🇫', 'Burkina Faso'], ['224', '🇬🇳', 'Guinée'], ['229', '🇧🇯', 'Bénin'], ['228', '🇹🇬', 'Togo'],
  ['227', '🇳🇪', 'Niger'], ['234', '🇳🇬', 'Nigeria'], ['233', '🇬🇭', 'Ghana'], ['27', '🇿🇦', 'Afrique du Sud'], ['212', '🇲🇦', 'Maroc'],
  ['213', '🇩🇿', 'Algérie'], ['216', '🇹🇳', 'Tunisie'], ['20', '🇪🇬', 'Égypte'], ['261', '🇲🇬', 'Madagascar'], ['33', '🇫🇷', 'France'],
  ['32', '🇧🇪', 'Belgique'], ['41', '🇨🇭', 'Suisse'], ['352', '🇱🇺', 'Luxembourg'], ['49', '🇩🇪', 'Allemagne'], ['44', '🇬🇧', 'Royaume-Uni'],
  ['353', '🇮🇪', 'Irlande'], ['31', '🇳🇱', 'Pays-Bas'], ['34', '🇪🇸', 'Espagne'], ['351', '🇵🇹', 'Portugal'], ['39', '🇮🇹', 'Italie'],
  ['46', '🇸🇪', 'Suède'], ['47', '🇳🇴', 'Norvège'], ['1', '🇺🇸', 'États-Unis / Canada'], ['55', '🇧🇷', 'Brésil'], ['86', '🇨🇳', 'Chine'],
  ['91', '🇮🇳', 'Inde'], ['971', '🇦🇪', 'Émirats arabes unis'], ['972', '🇮🇱', 'Israël'], ['90', '🇹🇷', 'Turquie'], ['61', '🇦🇺', 'Australie']];
const CODES_TEL = INDICATIFS.map((x) => x[0]).sort((a, b) => b.length - a.length);
// Numéro saisi → chiffres internationaux sans « + » (ex. 243812345678, 33612345678)
function normaliserTel(saisie, indicatif = '243') {
  const brut = String(saisie || '').trim();
  let d = brut.replace(/\D/g, '');
  if (brut.startsWith('+')) return d;            // déjà au format international
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return indicatif + d.slice(1);
  if (indicatif === '243' && d.length === 9) return '243' + d;
  if (d.startsWith(indicatif) && d.length >= indicatif.length + 8) return d;
  return indicatif + d;
}
function telValide(d) {
  if (d.startsWith('243')) return /^243\d{9}$/.test(d);   // RD Congo : 9 chiffres après l'indicatif
  const code = CODES_TEL.find((c) => d.startsWith(c));
  return !!code && d.length >= code.length + 6 && d.length <= 15;
}
const optionsIndicatifs = (choisi) => INDICATIFS.map(([c, dr, n]) => `<option value="${c}" ${c === choisi ? 'selected' : ''}>${dr} ${esc(n)} (+${c})</option>`).join('');
function indicatifMemorise() { try { return localStorage.getItem('mw-indicatif') || '243'; } catch (_) { return '243'; } }
function ouvrirModale(html) {
  $('#modale-boite').innerHTML = html;
  $('#modale').classList.remove('cache');
}
function fermerModale() { $('#modale').classList.add('cache'); $('#modale').classList.remove('obligatoire'); }
$('#modale').addEventListener('click', (e) => { if ((e.target.id === 'modale' && !$('#modale').classList.contains('obligatoire')) || e.target.closest('[data-fermer]')) fermerModale(); });

const estAdmin = () => etat.profil?.role === 'admin';
// Administrateur B : active les publications en attente, voit la présence en ligne (sauf l'administrateur), publie sans validation, suit la lecture biblique
const estModerateur = () => !!etat.moderateur && !estAdmin();

// ---------- Vidéo : le cadre prend la forme de la vidéo (verticale, carrée ou horizontale) ----------
function adapterVideo(v) {
  v.addEventListener('loadedmetadata', () => {
    if (v.videoWidth && v.videoHeight) v.closest('.clip')?.style.setProperty('--ratio', (v.videoWidth / v.videoHeight).toFixed(4));
  }, { once: true });
}

// ---------- Présence (visible uniquement par l'administrateur) ----------
const estEnLigne = (d) => !!d && Date.now() - new Date(d) < 3 * 60000;
function momentPrecis(d) {
  if (!d) return 'jamais';
  const j = new Date(d), heure = j.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const memeJour = (a, b) => a.toDateString() === b.toDateString();
  if (memeJour(j, new Date())) return `aujourd'hui à ${heure}`;
  if (memeJour(j, new Date(Date.now() - 864e5))) return `hier à ${heure}`;
  return `le ${dateCourte(d)} à ${heure}`;
}
// 🟢 Présence en ligne entre priorités réciproques (chacun peut la cacher dans son profil)
let presencesPrio = { le: 0, carte: new Map() };
async function majPresences(racine = document, forcer = false) {
  const zones = $$('[data-presence]', racine);
  if (!zones.length || !etat.session) return;
  if (forcer || Date.now() - presencesPrio.le > 30000) {
    const { data } = await sb.rpc('presence_priorites');
    presencesPrio = { le: Date.now(), carte: new Map((data || []).map((x) => [x.profil_id, x.vu_le])) };
  }
  zones.forEach((z) => {
    const id = z.dataset.presence;
    if (!presencesPrio.carte.has(id)) { z.innerHTML = ''; return; }
    const vu = presencesPrio.carte.get(id), mini = z.classList.contains('presence-mini');
    z.innerHTML = estEnLigne(vu) ? (mini ? '<span class="point-vert" title="En ligne">●</span>' : '<span class="en-ligne">● En ligne</span>')
      : mini ? '' : vu ? `<span class="doux">vu ${depuisLe(vu)}</span>` : '';
  });
}
setInterval(() => { if (document.visibilityState === 'visible') majPresences(document, true); }, 60000);
// Heure courte d'une bulle : « 19:14 », « hier 17:58 », « 20/12 17:58 »
function heureBulle(d) {
  const j = new Date(d), h = j.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (j.toDateString() === new Date().toDateString()) return h;
  if (j.toDateString() === new Date(Date.now() - 864e5).toDateString()) return `hier ${h}`;
  return `${j.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${h}`;
}
// Clic sur une notification du téléphone alors que l'application est déjà ouverte : aller droit à la page visée
navigator.serviceWorker?.addEventListener('message', (e) => {
  const l = e.data?.type === 'aller' && typeof e.data.lien === 'string' ? e.data.lien : null;
  if (l && l.startsWith('#/')) { if (location.hash === l) router(); else location.hash = l; }
});
let minuteriePresence = null;
function signalerPresence() {
  if (!etat.session || document.visibilityState !== 'visible') return;
  sb.rpc('signaler_presence', { p_source: MODE_PLAY ? 'play' : 'web' }).then(() => {});
}
function demarrerPresence() {
  clearInterval(minuteriePresence);
  if (!etat.session) return;
  signalerPresence();
  minuteriePresence = setInterval(signalerPresence, 60000);
}
document.addEventListener('visibilitychange', signalerPresence);

// ---------- Session & profil ----------
async function chargerProfil() {
  if (!etat.session) { etat.profil = null; etat.artiste = null; return; }
  const uid = etat.session.user.id;
  // Le numéro de téléphone n'est plus lisible directement (protégé) : on le demande à part, pour soi seul
  const [{ data: profil }, { data: artiste }, { data: tarifs }, { data: finAbo }, { data: monTel }] = await Promise.all([
    sb.from('profils').select('id, nom_complet, role, avatar_url, cree_le, photo_path').eq('id', uid).maybeSingle(),
    sb.from('artistes').select('*').eq('profil_id', uid).maybeSingle(),
    sb.from('tarifs').select('*'),
    sb.rpc('fin_abonnement'),
    sb.rpc('mon_telephone').then((r) => r, () => ({ data: null }))
  ]);
  if (profil) profil.telephone = monTel || etat.session.user.user_metadata?.telephone || '';
  // Artistes « gratuits » (exception décidée par l'administrateur) : tout est libre pour tous
  const { data: grat } = await sb.from('artistes').select('id').eq('gratuit', true);
  etat.gratuits = new Set((grat || []).map((x) => x.id));
  etat.finAbo = finAbo || null;
  etat.profil = profil;
  etat.artiste = artiste;
  etat.moderateur = !!(await sb.rpc('est_moderateur')).data;
  try { await chargerPagesSpeciales(); } catch (_) {}
  verifierMotDePasseAChanger();
  majModeLecture();
  // administrateur (A et B) : bulles « vient de se connecter » (lancées après le chargement complet du fichier)
  setTimeout(() => { try { if ((estAdmin() || estModerateur()) && !arrivees.minuteur) demarrerSurveillanceArrivees(); } catch (_) {} }, 1500);
  etat.tarifs = Object.fromEntries((tarifs || []).map((t) => [t.cle, t]));
}

// ---------- Routeur ----------
const routes = {
  connexion: vueConnexion,
  accueil: (p) => vueFil(p || 'actualites'),
  musique: vueAccueil,
  direct: vueDirect,
  directs: () => { location.replace('#/accueil/directs'); },
  notifications: vueNotifications,
  titre: vueTitre,
  artiste: vueArtiste,
  deposer: vueDeposer,
  profil: vueProfil,
  admin: vueAdmin,
  moderation: vueModeration,
  achats: vueAchats,
  soutien: vueSoutien,
  a: vuePageArtiste,
  album: vueAlbum,
  archives: vueArchives,
  affaires: vueAffaires,
  formules: vueFormules,
  pub: vueLienPublication,
  annonce: vueLienAnnonce,
  candidatures: vueCandidatures,
  bloques: vueBloques,
  enseignements: vueEnseignements,
  bible: vueBible,
  paiements: vueMesPaiements,
  appel: vueAppel,
  fil: vueFil,
  messages: vueMessages,
  membre: vueMembre,
  pro: vuePro,
  cv: vueCv,
  recruteur: vueRecruteur,
  abonnement: vueAbonnement,
  partenaires: vuePartenaires,
  soutenir: vueSoutenir,
  sonnerie: vueSonnerie,
  communions: vueCommunions,
  playlists: vuePlaylists,
  playlist: vuePlaylist,
  chants: vueChants
};

// ---------- Retour : on retrouve la ligne qu'on avait touchée (et non le haut de la page) ----------
const memoireRetour = new Map();   // adresse → { y, sel }
let hashAffiche = location.hash, nPageAffichee = null;
document.addEventListener('click', (e) => {
  const el = e.target.closest('#vue [data-id]') || e.target.closest('#vue a[href^="#/"]');
  if (!el) return;
  const sel = el.dataset.id ? `[data-id="${el.dataset.id.replace(/"/g, '')}"]` : `a[href="${el.getAttribute('href').replace(/"/g, '')}"]`;
  memoireRetour.set(location.hash, { y: window.scrollY, sel });
}, true);
let gesteUtilisateur = 0;
['touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, () => { gesteUtilisateur = Date.now(); }, { passive: true }));
function restaurerPosition(m) {
  if (!m) return;
  const debut = Date.now();
  let essais = 0;
  const essayer = () => {
    if (gesteUtilisateur > debut) return;   // la personne fait défiler elle-même : on n'insiste pas
    const el = m.sel && [...$$(m.sel, vue)].find((x) => x.offsetParent);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.classList.add('retour-ici'); setTimeout(() => el.classList.remove('retour-ici'), 1600);
      return;
    }
    if (document.documentElement.scrollHeight >= (m.y || 0) + innerHeight * 0.5) window.scrollTo(0, m.y || 0);
    if (++essais < 10) setTimeout(essayer, 200);
  };
  essayer();
}

async function router() {
  if (garde.ignorer) return;
  confierClipAuLecteur();
  // numéro de la page dans l'historique (une nouvelle page recevra le numéro suivant) : plus petit = vrai « retour »
  const nIci = history.state?.n ?? (garde.compteur + 1);
  const retour = nPageAffichee != null && nIci < nPageAffichee;
  nPageAffichee = nIci;
  if (hashAffiche !== location.hash) {
    const m = memoireRetour.get(hashAffiche) || {};
    memoireRetour.set(hashAffiche, { ...m, y: window.scrollY });
    hashAffiche = location.hash;
  }
  const [nom, ...reste] = (location.hash.replace(/^#\//, '') || 'accueil').split('/');
  const param = nom === 'album' ? reste.join('/') : reste[0];
  const connecte = !!etat.session;
  $('#nav').classList.toggle('cache', !connecte);
  $('#btn-messages')?.classList.toggle('cache', !connecte);
  if (!connecte && nom !== 'connexion') { location.hash = '#/connexion'; return; }
  if (connecte && nom === 'connexion') { location.hash = '#/accueil'; return; }
  const SECTION_MUSIQUE = ['musique', 'artiste', 'deposer', 'titre', 'a', 'album', 'soutien', 'chants', 'playlists', 'playlist'];
  $$('#nav a').forEach((a) => a.classList.toggle('actif', a.dataset.route === nom
    || (['fil', 'direct', 'directs'].includes(nom) && a.dataset.route === 'accueil')
    || (SECTION_MUSIQUE.includes(nom) && a.dataset.route === 'musique')
    || (['admin', 'achats', 'abonnement', 'pro', 'recruteur', 'cv'].includes(nom) && a.dataset.route === 'profil')));
  // Sous-onglets de la section Musique : Musique | Artiste
  const om = $('#onglets-musique');
  if (om) {
    om.classList.toggle('cache', !['musique', 'artiste', 'deposer', 'soutien', 'playlists', 'playlist'].includes(nom));
    om.querySelectorAll('a').forEach((x) => x.classList.toggle('actif', x.dataset.o === (['musique', 'soutien'].includes(nom) ? nom : ['playlists', 'playlist'].includes(nom) ? 'playlists' : 'artiste')));
  }
  $('#btn-messages')?.classList.toggle('actif', nom === 'messages');
  clearInterval(minuterieConversation);
  majBadgeMessages();
  majAlertesAdmin();
  majBadgeFil();
  majBadgeNotifs();
  $('#btn-notifs')?.classList.toggle('actif', nom === 'notifications');
  $('#btn-notifs')?.classList.toggle('cache', !connecte);
  window.scrollTo(0, 0);
  try {
    await (routes[nom] || (() => vueFil('actualites')))(param);
    if (retour) restaurerPosition(memoireRetour.get(location.hash));
  } catch (e) {
    erreur(e);
    vue.innerHTML = `<div class="vide"><span class="grand">⚠</span>Impossible de charger cette page.<br><button class="btn secondaire petit" id="btn-recharger" style="margin-top:14px">Réessayer</button></div>`;
    $('#btn-recharger').onclick = () => location.reload();
  }
}
window.addEventListener('hashchange', router);

// ---------- À chaque ouverture, l'application commence par l'Accueil ----------
// Sauf si on l'ouvre par un lien précis (chanson partagée, notification, direct, profil…).
const LIENS_PRECIS = /^#\/(pub|annonce|titre|direct|appel|affaires|formules|candidatures|a|album|membre|messages|notifications|accueil|fil|cv|deposer)\/./;
const DEPUIS_NOTIF = /^#\/(notifications|admin|candidatures)/;
let ouvertureFraiche = false;
(function ouvrirSurAccueil() {
  const h = location.hash;
  // Simple rechargement (mise à jour, « Réessayer ») : on reste sur la même page
  let recharge = false;
  try { recharge = performance.getEntriesByType('navigation')[0]?.type === 'reload' || sessionStorage.getItem('mw-ouverte') === '1'; sessionStorage.setItem('mw-ouverte', '1'); } catch (_) {}
  if (recharge) return;
  ouvertureFraiche = true;
  if (!LIENS_PRECIS.test(h) && !DEPUIS_NOTIF.test(h) && h !== '#/accueil') history.replaceState(history.state, '', location.pathname + location.search + '#/accueil');
})();
// Retour dans l'application après plus de 10 minutes : on repart aussi de l'Accueil
let cacheeDepuis = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { cacheeDepuis = Date.now(); return; }
  const longtemps = cacheeDepuis && Date.now() - cacheeDepuis > 10 * 60 * 1000;
  cacheeDepuis = 0;
  if (!longtemps) return;
  const h = location.hash;
  const occupe = /^#\/(deposer|direct\/|messages\/)/.test(h) || $('#form-depot button[disabled]') || !$('#modale').classList.contains('cache');
  if (!occupe && !h.startsWith('#/accueil')) location.hash = '#/accueil';
  if (!occupe) setTimeout(rappelEvenements, 1200);
});

// ---------- Rappel des événements : dès 5 jours avant leur date, à chaque ouverture ----------
async function rappelEvenements() {
  if (!etat.session || !$('#modale').classList.contains('cache') || location.hash.startsWith('#/connexion')) return;
  const fin = new Date(Date.now() + 5 * 864e5);
  fin.setHours(23, 59, 59, 999);
  let data = null, error = null;
  try {
    ({ data, error } = await sb.from('publications').select('id, evt_titre, evt_date, evt_lieu, billetterie, billet_par_categorie, prix_billet, devise_billet, categories_billets(id, nom, prix, devise, ordre)')
      .eq('type', 'evenement').eq('statut', 'publie')
      .gte('evt_date', new Date(Date.now() - 3 * 3600e3).toISOString()).lte('evt_date', fin.toISOString())
      .order('evt_date', { ascending: true }).limit(10));
  } catch (e) { console.warn(e); return; }
  if (error || !data?.length) return;
  const proches = data.filter((p) => new Date(p.evt_date) >= debutDuJour() && new Date(p.evt_date) <= fin);
  if (!proches.length) return;
  await chargerMesBillets();
  if (!$('#modale').classList.contains('cache')) return;
  // Message adapté : billet déjà acheté, billet à acheter, ou simple rappel de préparation
  const message = (p) => {
    if (!p.billetterie) return '<span class="rappel-msg">🙏 Préparez-vous pour y participer.</span>';
    const b = etat.mesBillets[p.id];
    if (b) return `<span class="rappel-msg ok">✓ Vous avez votre billet${b.categories.length ? ' ' + esc(b.categories.join(', ')) : ''}${b.quantite > 1 ? ` (${b.quantite} places)` : ''}. Préparez-vous, et gardez votre code : <b>${esc(b.codes[0])}</b></span>`;
    return `<span class="rappel-msg">🎟 Vous n'avez pas encore de billet (${prixAffiche(p)}).</span><span class="btn petit rappel-achat" data-acheter="${p.id}">Acheter mon billet</span>`;
  };
  ouvrirModale(`
    <div class="rappel-evt">
      <div class="rappel-icone">📅</div>
      <h2 style="margin:6px 0 2px">${proches.length > 1 ? 'Événements à venir' : 'Événement à venir'}</h2>
      <p class="doux petit" style="margin:0 0 12px">N'oubliez pas :</p>
      ${proches.map((p) => `
        <button class="carte rappel-ligne" data-evt="${p.id}">
          <span class="rappel-quand">${esc(compteARebours(p.evt_date))}</span>
          <b>${esc(p.evt_titre || 'Événement')}</b>
          <span class="doux petit">${esc(dateEvenement(p.evt_date))}${p.evt_lieu ? ' · 📍 ' + esc(p.evt_lieu) : ''}</span>
          ${message(p)}
        </button>`).join('')}
      <button class="btn secondaire plein" style="margin-top:6px" data-fermer>Fermer</button>
    </div>`);
  $$('#modale [data-evt]').forEach((b) => b.onclick = (e) => {
    const achat = e.target.closest('[data-acheter]');
    if (achat) { const p = proches.find((x) => x.id === achat.dataset.acheter); fermerModale(); return ouvrirBillet(p); }
    try { sessionStorage.setItem('mw-cible', b.dataset.evt); } catch (_) {}
    fermerModale();
    if (location.hash === '#/accueil/evenements') router(); else location.hash = '#/accueil/evenements';
  });
}

// ---------- Bouton « retour » ----------
// Ailleurs que sur l'Accueil : retour = page précédente, jusqu'à l'Accueil.
// Sur l'Accueil : retour = « Quitter MongongoWay ? ». S'il accepte, l'application se ferme.
const estAccueil = (h) => { const n = String(h || '').replace(/^#\/?/, '').split('/')[0]; return !n || n === 'accueil' || n === 'fil'; };
const garde = { ignorer: false, quitter: false, hashAvant: location.hash, demande: false, pos: 1, compteur: 1 };
(function gardeRetour() {
  try {
    history.replaceState({ ...(history.state || {}), mw: 'base', n: 0 }, '', location.href);
    history.pushState({ mw: 'garde', n: 1 }, '', location.href);
  } catch (_) { return; }
  // chaque page de l'historique reçoit un numéro : un numéro plus petit = vrai « retour »
  const numeroter = () => {
    if (history.state?.n == null) { try { history.replaceState({ ...(history.state || {}), n: ++garde.compteur }, '', location.href); } catch (_) {} }
    garde.pos = history.state?.n ?? garde.pos;
  };
  const empiler = (url) => { try { history.pushState({ mw: 'garde', n: ++garde.compteur }, '', url); } catch (_) {} garde.pos = garde.compteur; };
  window.addEventListener('hashchange', () => { if (!garde.ignorer) { garde.hashAvant = location.hash; numeroter(); } });
  const fermerDemande = () => { if (garde.demande) { garde.demande = false; fermerModale(); } };
  const rester = () => { fermerDemande(); };
  const quitter = () => {
    garde.quitter = true; garde.demande = false;
    fermerModale();
    try { window.close(); } catch (_) {}
    // Sur Android : on renvoie tout de suite à l'écran d'accueil du téléphone (MongongoWay se ferme d'un coup).
    if (/Android/i.test(navigator.userAgent)) {
      try { location.href = 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.HOME;launchFlags=0x10000000;end'; } catch (_) {}
    }
    // Si le téléphone n'a pas obéi : on revient au tout début de l'historique, un dernier « retour » ferme l'application.
    setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      const pas = Math.max(1, history.length - 1);
      try { history.go(-pas); } catch (_) {}
    }, 700);
    setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      ouvrirModale(`<div class="quitter-app"><div class="quitter-icone retour-anime">◁</div>
        <h2 style="margin:6px 0 4px">Touchez « retour » une dernière fois</h2>
        <p class="doux petit" style="margin:0 0 16px">Appuyez sur le bouton ou le geste <b>retour</b> du téléphone : MongongoWay se fermera.</p>
        <button class="btn secondaire plein" id="btn-rester2">Rester dans l'application</button></div>`);
      $('#btn-rester2').onclick = () => { garde.quitter = false; fermerModale(); empiler('#/accueil'); garde.hashAvant = '#/accueil'; router(); };
    }, 1200);
  };
  const demanderSortie = () => {
    if (garde.demande) return;
    garde.demande = true;
    if (audio.src && !audio.paused) {
      const ens = !!etat.enCours?.ensId;
      ouvrirModale(`
      <div class="quitter-app">
        <div class="quitter-icone">🎧</div>
        <h2 style="margin:6px 0 4px">${ens ? 'Un enseignement est en cours' : 'Une écoute est en cours'}</h2>
        <p class="doux petit" style="margin:0 0 12px">Pour l'écouter jusqu'à la fin, ne fermez pas l'application : appuyez sur le bouton <b>Accueil</b> (○) de votre téléphone. Le son continue, même écran éteint, et vous pouvez l'arrêter depuis la barre de notifications.</p>
        <div style="display:grid;gap:10px">
          <button class="btn" id="btn-rester">🎧 Continuer l'écoute</button>
          <button class="btn secondaire" id="btn-quitter">Arrêter et quitter</button>
        </div>
      </div>`);
      $('#btn-rester').onclick = rester;
      $('#btn-quitter').onclick = () => { audio.pause(); quitter(); };
      $('#modale').addEventListener('click', function fond(ev) { if (ev.target.id === 'modale') { this.removeEventListener('click', fond); rester(); } });
      return;
    }
    ouvrirModale(`
      <div class="quitter-app">
        <div class="quitter-icone">👋</div>
        <h2 style="margin:6px 0 4px">Quitter MongongoWay ?</h2>
        <p class="doux petit" style="margin:0 0 16px">Touchez « Quitter » pour fermer l'application.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button class="btn secondaire" id="btn-rester">Rester</button>
          <button class="btn" id="btn-quitter">Quitter</button>
        </div>
      </div>`);
    $('#btn-rester').onclick = rester;
    $('#btn-quitter').onclick = quitter;
    $('#modale').addEventListener('click', function fond(ev) { if (ev.target.id === 'modale') { this.removeEventListener('click', fond); rester(); } });
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !garde.quitter) return;
    garde.quitter = false; fermerModale();
    empiler('#/accueil'); garde.hashAvant = '#/accueil';
    if (!estAccueil(location.hash)) location.hash = '#/accueil'; else router();
  });
  window.addEventListener('popstate', (e) => {
    if (garde.quitter) return;                              // on sort : laisser faire le téléphone
    if (typeof lecteurVideos !== 'undefined' && lecteurVideos?.ouvert) return;   // le lecteur vidéo se ferme seul
    const n = e.state?.n;
    if (n == null || n >= garde.pos) { if (n != null) garde.pos = n; return; }   // navigation vers l'avant : rien à faire
    // ---- vrai « retour » ----
    const avant = garde.hashAvant;
    if (garde.demande && audio.src && !audio.paused) {        // écoute en cours : retour = on garde l'écoute
      garde.ignorer = true; empiler(avant || '#/accueil');
      setTimeout(() => { garde.ignorer = false; garde.hashAvant = location.hash; }, 0);
      return fermerDemande();
    }
    if (garde.demande) return quitter();                     // retour pendant la question = quitter
    if (estAccueil(avant)) {                                 // depuis l'Accueil : on reste et on propose de quitter
      garde.ignorer = true;
      empiler(avant || '#/accueil');
      setTimeout(() => { garde.ignorer = false; garde.hashAvant = location.hash; }, 0);
      return demanderSortie();
    }
    garde.pos = n;
    if (e.state?.mw === 'base' && !estAccueil(location.hash)) {   // tout au début, mais pas sur l'Accueil : on ramène à l'Accueil
      try { history.replaceState({ mw: 'base', n: 0 }, '', '#/accueil'); } catch (_) {}
      empiler('#/accueil'); garde.hashAvant = '#/accueil';
      router();
    }
  });
})();

// =========================================================
// CONNEXION / INSCRIPTION
// =========================================================
function vueConnexion() {
  let mode = 'connexion';
  const dessiner = () => {
    vue.innerHTML = `
      <div class="accueil-connexion">
        <img src="icon-512.png" alt="">
        <h1>Mongongo<span style="color:var(--or)">Way</span></h1>
        <p class="doux">Se rassembler en tant que croyants, louer, travailler et entreprendre ensemble.<br>Écoute gratuite, partout.</p>
        <div class="onglets">
          <button data-mode="connexion" class="${mode === 'connexion' ? 'actif' : ''}">Se connecter</button>
          <button data-mode="inscription" class="${mode === 'inscription' ? 'actif' : ''}">Créer un compte</button>
        </div>
        <form class="form-connexion" id="form-auth">
          ${mode === 'inscription' ? `
            <label for="nom">Nom complet</label>
            <input id="nom" required autocomplete="name" placeholder="Ex. Grâce Mbuyi">
            <div class="deux-colonnes">
              <div><label for="ins-pays">Pays</label><input id="ins-pays" required list="liste-pays-ins" maxlength="80" autocomplete="country-name" placeholder="Ex. RD Congo"></div>
              <div><label for="ins-ville">Ville</label><input id="ins-ville" required maxlength="80" autocomplete="address-level2" placeholder="Ex. Kinshasa"></div>
            </div>
            <datalist id="liste-pays-ins">${PAYS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
            <p class="doux petit" style="margin:4px 0 0">🔒 Pays et ville : visibles seulement par l'administration.</p>` : ''}
          <label for="tel">Numéro de téléphone</label>
          <div class="champ-tel">
            <select id="indicatif" aria-label="Pays (indicatif téléphonique)">${optionsIndicatifs(indicatifMemorise())}</select>
            <input id="tel" type="tel" required inputmode="tel" autocomplete="tel-national" placeholder="${indicatifMemorise() === '243' ? 'Ex. 0812345678' : 'Votre numéro'}">
          </div>
          <label for="mdp">Mot de passe</label>
          <input id="mdp" type="password" required minlength="6" autocomplete="${mode === 'inscription' ? 'new-password' : 'current-password'}" placeholder="6 caractères minimum">
          <button class="btn plein" type="submit">${mode === 'inscription' ? 'Créer mon compte' : 'Se connecter'}</button>
          ${mode === 'inscription' ? '' : '<button type="button" class="lien-bouton petit" id="mdp-oublie" style="margin-top:10px">Mot de passe oublié ?</button>'}
        </form>
      </div>`;
    $$('.onglets button').forEach((b) => b.onclick = () => { mode = b.dataset.mode; dessiner(); });
    $('#mdp-oublie')?.addEventListener('click', () => ouvrirModale(`<h2 style="margin-top:0">🔑 Mot de passe oublié</h2>
      <p>Contactez l'<b>administrateur de MongongoWay</b> (ou demandez à un responsable de le prévenir) en donnant votre <b>nom</b> et votre <b>numéro de téléphone</b>.</p>
      <p>Il vous transmettra un <b>mot de passe provisoire</b>. Connectez-vous avec : l'application vous demandera alors de choisir votre nouveau mot de passe.</p>
      <button class="btn plein" data-fermer>J'ai compris</button>`));
    $('#indicatif').onchange = (e) => { $('#tel').placeholder = e.target.value === '243' ? 'Ex. 0812345678' : 'Votre numéro'; };
    $('#form-auth').onsubmit = async (e) => {
      e.preventDefault();
      const indicatif = $('#indicatif').value;
      const tel = normaliserTel($('#tel').value, indicatif);
      if (!telValide(tel)) return toast(indicatif === '243' ? 'Numéro invalide. Exemple : 0812345678' : 'Numéro invalide : vérifiez le pays choisi et le numéro.', true);
      try { localStorage.setItem('mw-indicatif', indicatif); } catch (_) {}
      const email = `${tel}@${DOMAINE_TEL}`;
      const password = $('#mdp').value;
      const bouton = e.submitter; bouton.disabled = true;
      try {
        if (mode === 'inscription') {
          const nom = $('#nom').value.trim();
          const lieu = { pays: $('#ins-pays').value.trim(), ville: $('#ins-ville').value.trim() };
          if (lieu.pays.length < 2 || !lieu.ville) return toast('Indiquez votre pays et votre ville.', true);
          const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nom_complet: nom, telephone: '+' + tel } } });
          if (error) throw error;
          try { localStorage.setItem('mw-lieu-attente', JSON.stringify(lieu)); } catch (_) {}   // enregistré dès la première session
          if (!data.session) {
            toast('Compte créé. Il doit être activé par l\'administrateur avant la connexion.');
            mode = 'connexion'; dessiner();
            return;
          }
          toast(`Bienvenue ${nom.split(' ')[0]} !`);
          try { localStorage.setItem('mw-accueil-notif', '1'); } catch (_) {}   // 1re étape après l'inscription : activer les notifications
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } catch (err) { erreur(err); } finally { bouton.disabled = false; }
    };
  };
  dessiner();
}

// =========================================================
// ACCUEIL
// =========================================================
async function vueAccueil() {
  chargement();
  const { data: titres, error } = await sb
    .from('titres')
    .select('id, titre, genre, album, piste, pochette_path, audio_path, video_path, duree_sec, nb_ecoutes, nb_auditeurs, prix_telechargement, prix_video, devise, publie_le, artistes(id, nom_scene, type)')
    .eq('statut', 'publie')
    .order('publie_le', { ascending: false })
    .limit(1000);
  if (error) throw error;
  etat.catalogue = titres;
  // Nouveautés : seulement les titres publiés depuis moins de 5 jours
  const limiteNouv = Date.now() - 5 * 86400000;
  const recents = titres.filter((t) => t.publie_le && new Date(t.publie_le).getTime() >= limiteNouv);
  if (!vueAccueil.tri) vueAccueil.tri = recents.length ? 'nouveautes' : 'albums';

  const prenom = (etat.profil?.nom_complet || '').split(' ')[0];
  vue.innerHTML = `
    <div class="banniere">
      <h1>${prenom ? `Mbote ${esc(prenom)} !` : 'Mbote !'}</h1>
      <p>${estAbonne() ? 'Vous êtes abonné : écoute dans l\'ordre, clips à la suite et téléchargements gratuits.' : (MODE_PLAY ? 'Écoute gratuite de tous les titres, en lecture aléatoire.' : 'Écoute gratuite en lecture aléatoire. <a href="#/abonnement" style="color:#fff;text-decoration:underline">Abonnez-vous</a> pour écouter dans l\'ordre et télécharger gratuitement.')}</p>
    </div>
    <div id="zone-ens-musique"></div>
    <a class="carte lien-enseignements lien-chants" href="#/chants">
      <span class="ens-ico">🎼</span>
      <span><b>Recueil de chants</b><br><span class="doux petit">« Chantons dans la Voie » · recherche par numéro ou par titre</span></span>
      <span class="doux">›</span></a>
    <div class="recherche"><input id="cherche" type="search" placeholder="Rechercher un titre, un artiste, un genre…"></div>
    <div class="actions-hasard">
      <button class="btn secondaire petit" id="tout-hasard">🔀 Écouter au hasard</button>
      ${titres.some((t) => t.video_path) ? `<button class="btn secondaire petit" id="clips-hasard">🎬 Clips au hasard${estAbonne() ? '' : ' 🔒'}</button>` : ''}
    </div>
    <div class="onglets onglets-4" style="margin:6px 0 14px">
      <button data-tri="nouveautes" class="${(vueAccueil.tri || 'nouveautes') === 'nouveautes' ? 'actif' : ''}">Nouveautés</button>
      <button data-tri="ecoutes" class="${vueAccueil.tri === 'ecoutes' ? 'actif' : ''}">Les plus écoutés</button>
      <button data-tri="albums" class="${vueAccueil.tri === 'albums' ? 'actif' : ''}">Albums</button>
      <button data-tri="artistes" class="${vueAccueil.tri === 'artistes' ? 'actif' : ''}">Artistes</button>
    </div>
    <div id="liste" class="liste"></div>`;
  raccourciEnseignements($('#zone-ens-musique'));
  $('#tout-hasard').onclick = () => { etat.file = melanger(titres.filter((t) => t.audio_path || t.video_path)); if (etat.file[0]) jouer(etat.file[0]); else toast('Aucun titre à écouter pour le moment.'); };
  $('#clips-hasard')?.addEventListener('click', () => {
    const clips = melanger(titres.filter((t) => t.video_path && titreLibre(t)));
    if (!clips.length) { location.hash = '#/abonnement'; return toast('Fonction réservée aux abonnés.'); }
    regarderClips(clips, 0);
  });
  const parAuditeurs = (a, b) => (b.nb_auditeurs || 0) - (a.nb_auditeurs || 0) || (b.nb_ecoutes || 0) - (a.nb_ecoutes || 0);
  const dessinerListe = (liste0, q = '') => {
    if (vueAccueil.tri === 'albums' || vueAccueil.tri === 'artistes') {
      const zone = $('#liste');
      zone.className = 'grille-albums';
      zone.innerHTML = vueAccueil.tri === 'albums' ? grilleAlbums(titres, q) : grilleArtistes(titres, q);
      return;
    }
    $('#liste').className = 'liste';
    const classement = vueAccueil.tri === 'ecoutes';
    const liste = classement ? [...liste0].sort(parAuditeurs) : (q ? liste0 : liste0.filter((t) => recents.includes(t)));
    etat.file = liste;
    $('#liste').innerHTML = liste.length ? liste.map((t, i) => classement ? ligneClassement(t, i) : ligneTitre(t)).join('') : `
      <div class="vide"><span class="grand">♪</span>${q ? 'Aucun résultat.' : !classement && titres.length ? 'Aucune nouveauté ces 5 derniers jours.<br>Découvrez les <a href="#" id="voir-albums" style="color:var(--or)">albums</a>.' : titres.length ? 'Aucun résultat.' : 'Aucun titre publié pour le moment.<br>Les premiers chants arrivent bientôt !'}</div>`;
    brancherLignes($('#liste'));
    $('#voir-albums')?.addEventListener('click', (e) => { e.preventDefault(); $('[data-tri="albums"]').click(); });
  };
  dessinerListe(titres);
  $$('[data-tri]').forEach((b) => b.onclick = () => {
    vueAccueil.tri = b.dataset.tri;
    $$('[data-tri]').forEach((x) => x.classList.toggle('actif', x === b));
    $('#cherche').dispatchEvent(new Event('input'));
  });
  $('#cherche').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    dessinerListe(!q ? titres : titres.filter((t) =>
      [t.titre, t.genre, t.album, t.artistes?.nom_scene].some((v) => (v || '').toLowerCase().includes(q))), q);
  };
  if (vueAccueil.tri === 'albums' || vueAccueil.tri === 'artistes') dessinerListe(titres);
}

// ---------- Albums et artistes ----------
function regrouperAlbums(titres) {
  const g = new Map();
  for (const t of titres) {
    if (!t.album || !t.artistes?.id) continue;
    const cle = t.artistes.id + '|' + t.album;
    if (!g.has(cle)) g.set(cle, { cle, nom: t.album, artiste: t.artistes, titres: [] });
    g.get(cle).titres.push(t);
  }
  const albums = [...g.values()];
  albums.forEach((a) => {
    a.titres.sort((x, y) => (x.piste || 999) - (y.piste || 999) || new Date(x.publie_le) - new Date(y.publie_le));
    a.pochette = a.titres.find((t) => t.pochette_path)?.pochette_path || null;
    a.duree = a.titres.reduce((s, t) => s + (t.duree_sec || 0), 0);
    a.recent = a.titres.reduce((m, t) => (t.publie_le > m ? t.publie_le : m), '');
  });
  return albums.sort((x, y) => String(y.recent).localeCompare(String(x.recent)));
}
const lienAlbum = (artisteId, nom) => `#/album/${artisteId}/${encodeURIComponent(nom)}`;
const dureeLongue = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)} min`);
function grilleAlbums(titres, q = '') {
  const albums = regrouperAlbums(titres).filter((a) => !q || [a.nom, a.artiste.nom_scene].some((v) => (v || '').toLowerCase().includes(q)));
  if (!albums.length) return `<div class="vide" style="grid-column:1/-1"><span class="grand">💿</span>${q ? 'Aucun album trouvé.' : 'Aucun album pour le moment.'}</div>`;
  return albums.map((a) => `
    <a class="carte-album" href="${lienAlbum(a.artiste.id, a.nom)}">
      ${imgPochette(a.pochette, 'pochette pochette-album')}
      <b>${esc(a.nom)}</b>
      <span class="doux petit">${esc(a.artiste.nom_scene)}</span>
      <span class="doux petit">${a.titres.length} titre${a.titres.length > 1 ? 's' : ''}${a.duree ? ' · ' + dureeLongue(a.duree) : ''}</span>
    </a>`).join('');
}
function grilleArtistes(titres, q = '') {
  const m = new Map();
  for (const t of titres) {
    const a = t.artistes; if (!a?.id) continue;
    if (!m.has(a.id)) m.set(a.id, { ...a, titres: 0, albums: new Set(), pochette: null, auditeurs: 0 });
    const x = m.get(a.id);
    x.titres++; if (t.album) x.albums.add(t.album);
    if (!x.pochette && t.pochette_path) x.pochette = t.pochette_path;
    x.auditeurs += t.nb_auditeurs || 0;
  }
  const liste = [...m.values()].filter((a) => !q || (a.nom_scene || '').toLowerCase().includes(q)).sort((x, y) => x.nom_scene.localeCompare(y.nom_scene, 'fr'));
  if (!liste.length) return `<div class="vide" style="grid-column:1/-1"><span class="grand">🎤</span>${q ? 'Aucun artiste trouvé.' : 'Aucun artiste pour le moment.'}</div>`;
  return liste.map((a) => `
    <a class="carte-album carte-artiste" href="#/a/${a.id}">
      ${a.pochette ? imgPochette(a.pochette, 'pochette pochette-album rond') : `<div class="avatar-artiste">${esc(a.nom_scene.charAt(0).toUpperCase())}</div>`}
      <b>${esc(a.nom_scene)}</b>
      <span class="doux petit">${a.titres} titre${a.titres > 1 ? 's' : ''}${a.albums.size ? ` · ${a.albums.size} album${a.albums.size > 1 ? 's' : ''}` : ''}</span>
    </a>`).join('');
}

// Page d'un album : pochette, informations et pistes dans l'ordre
async function vueAlbum(param) {
  chargement();
  const [artisteId, ...reste] = String(param || '').split('/');
  const nom = decodeURIComponent(reste.join('/'));
  const { data: titres, error } = await sb.from('titres')
    .select('id, titre, genre, album, piste, pochette_path, audio_path, video_path, duree_sec, nb_ecoutes, nb_auditeurs, publie_le, artistes(id, nom_scene, type)')
    .eq('artiste_id', artisteId).eq('album', nom).eq('statut', 'publie');
  if (error) throw error;
  const { data: alb } = await sb.from('albums').select('pochette_path').eq('artiste_id', artisteId).eq('nom', nom).maybeSingle();
  const a = regrouperAlbums(titres || [])[0];
  if (a && alb?.pochette_path) a.pochette = alb.pochette_path;
  const peutModifier = !!etat.session && (etat.artiste?.id === artisteId || estAdmin());
  if (!a) { vue.innerHTML = '<div class="vide"><span class="grand">💿</span>Cet album n\'existe pas ou n\'a pas encore de titre publié.</div>'; return; }
  const abo = estAbonne() || artisteGratuit(artisteId);
  const ecoutes = a.titres.reduce((s, t) => s + (t.nb_ecoutes || 0), 0);
  vue.innerHTML = `
    <div class="tete-album">
      ${imgPochette(a.pochette, 'pochette pochette-grande')}
      <div>
        <div class="doux petit">ALBUM</div>
        <h1 style="margin:2px 0 4px">${esc(a.nom)}</h1>
        <a href="#/a/${a.artiste.id}" style="color:var(--or);font-weight:600">${esc(a.artiste.nom_scene)}</a>
        <div class="doux petit" style="margin-top:4px">${a.titres.length} titre${a.titres.length > 1 ? 's' : ''}${a.duree ? ' · ' + dureeLongue(a.duree) : ''} · ${ecoutes.toLocaleString('fr-FR')} lecture${ecoutes > 1 ? 's' : ''}</div>
      </div>
    </div>
    <div class="actions" style="justify-content:flex-start">
      <button class="btn" id="album-tout">▶ Écouter l'album${abo ? '' : ' 🔒'}</button>
      ${a.titres.some((t) => t.video_path) ? `<button class="btn secondaire" id="album-clips">▶ Clips à la suite${abo ? '' : ' 🔒'}</button>` : ''}
      <button class="btn secondaire" id="album-partager">↗ Partager</button>
      ${peutModifier ? `<button class="btn secondaire" id="album-pochette">🖼 ${a.pochette ? 'Changer la pochette' : 'Ajouter une pochette'}</button><input type="file" id="fichier-pochette-album" accept="image/jpeg,image/png,image/webp" class="cache">` : ''}
    </div>
    ${artisteGratuit(artisteId) ? '<p class="note-paiement">🎁 Album offert : écoute dans l\'ordre, clips à la suite et téléchargements gratuits pour tous.</p>' : ''}
    ${!abo && !MODE_PLAY ? '<p class="doux petit">Sans abonnement, chaque titre s\'écoute gratuitement, puis la lecture continue au hasard. <a href="#/abonnement">S\'abonner</a> pour écouter l\'album dans l\'ordre.</p>' : ''}
    <div class="liste" id="liste-album">${a.titres.map((t, i) => ligneTitre(t).replace('<div class="lt-infos">', `<div class="num-piste">${t.piste || i + 1}</div><div class="lt-infos">`)).join('')}</div>`;
  etat.file = a.titres;
  brancherLignes($('#liste-album'));
  $('#liste-album').addEventListener('click', () => { etat.file = a.titres; }, true);
  $('#album-tout').onclick = () => {
    if (!abo) { location.hash = '#/abonnement'; return toast('Écouter un album dans l\'ordre est réservé aux abonnés.'); }
    etat.file = a.titres; jouer(a.titres[0]);
  };
  $('#album-clips')?.addEventListener('click', () => {
    if (!abo) { location.hash = '#/abonnement'; return toast('Fonction réservée aux abonnés.'); }
    const clips = a.titres.filter((t) => t.video_path); if (clips[0]) regarderClips(clips, 0);
  });
  $('#album-pochette')?.addEventListener('click', () => $('#fichier-pochette-album').click());
  $('#fichier-pochette-album')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const b = $('#album-pochette'); b.disabled = true; b.textContent = 'Envoi de la pochette…';
    try {
      const img = await preparerPhoto(f);
      if (img.size > 5 * 1024 * 1024) throw new Error('Image trop lourde (5 Mo max.).');
      const chemin = `${etat.session.user.id}/album-${Date.now()}.jpg`;
      const up = await sb.storage.from('pochettes').upload(chemin, img, { contentType: img.type || 'image/jpeg' });
      if (up.error) throw up.error;
      const { error: e2 } = await sb.from('albums').upsert({ artiste_id: artisteId, nom, pochette_path: chemin, modifie_le: new Date().toISOString() }, { onConflict: 'artiste_id,nom' });
      if (e2) { sb.storage.from('pochettes').remove([chemin]); throw e2; }
      toast('✓ Pochette de l\'album mise à jour : tous ses titres la reprennent.');
      vueAlbum(param);
    } catch (err) { b.disabled = false; b.textContent = '🖼 Changer la pochette'; erreur(err); }
  });
  $('#album-partager').onclick = async () => {
    const lien = `${location.origin}${location.pathname}${lienAlbum(a.artiste.id, a.nom)}`;
    const texte = `Écoutez l'album « ${a.nom} » de ${a.artiste.nom_scene} sur MongongoWay`;
    try { if (navigator.share) return await navigator.share({ title: a.nom, text: texte, url: lien }); } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${texte} : ${lien}`); toast('Lien de l\'album copié.'); } catch (_) { toast(lien); }
  };
}

// Ligne du classement « Les plus écoutés » : rang + nombre d'auditeurs (un compte = une fois)
function ligneClassement(t, i) {
  const n = t.nb_auditeurs || 0;
  return ligneTitre(t)
    .replace('<div class="lt-infos">', `<div class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</div><div class="lt-infos">`)
    .replace('<button class="lt-play"', `<div class="compte-auditeurs"><b>${n.toLocaleString('fr-FR')}</b><span>auditeur${n > 1 ? 's' : ''}</span></div><button class="lt-play"`);
}

function ligneTitre(t) {
  const enCours = etat.enCours?.id === t.id;
  return `
    <div class="ligne-titre ${enCours ? 'en-cours' : ''}" data-id="${t.id}">
      ${imgPochette(t.pochette_path)}
      <div class="lt-infos">
        <div class="lt-titre">${esc(t.titre)}${t.video_path ? ' <span class="badge-clip">CLIP</span>' : ''}</div>
        <div class="lt-artiste">${esc(t.artistes?.nom_scene || '')}${t.genre ? ' · ' + esc(t.genre) : ''}${t.duree_sec ? ' · ' + duree(t.duree_sec) : ''}</div>
      </div>
      <button class="lt-play" data-jouer="${t.id}" aria-label="Écouter">${enCours && !$('#audio').paused ? '❚❚' : '▶'}</button>
    </div>`;
}
function brancherLignes(racine) {
  $$('.ligne-titre', racine).forEach((l) => {
    l.onclick = (e) => {
      const id = l.dataset.id;
      const t = etat.file.find((x) => x.id === id);
      if (e.target.closest('[data-jouer]')) {
        if (etat.enCours?.id === id) basculerLecture(); else jouer(t);
      } else {
        location.hash = `#/titre/${id}`;
      }
    };
  });
}

// =========================================================
// TEXTES LONGS : repliés dans le fil, « Lire la suite » ou lecture en plein écran
// =========================================================
const texteEstLong = (t) => (t || '').length > 550 || (t || '').split('\n').length > 9;
function blocTexte(t) {
  if (!texteEstLong(t)) return `<p class="pub-texte">${texteRiche(t)}</p>`;
  return `<div class="pub-texte-zone replie"><p class="pub-texte">${texteRiche(t)}</p>
    <div class="pub-texte-outils"><button type="button" class="lien-bouton" data-deplier>Lire la suite ▾</button><button type="button" class="lien-bouton" data-plein-ecran>⛶ Plein écran</button></div></div>`;
}
var lecturePleine = { ouvert: false, taille: 19 };
try { lecturePleine.taille = Number(localStorage.getItem('mw-taille-lecture')) || 19; } catch (_) {}
document.addEventListener('click', (e) => {
  const dep = e.target.closest('[data-deplier]');
  if (dep) {
    e.stopPropagation();
    const z = dep.closest('.pub-texte-zone'), ouvert = z.classList.toggle('replie') === false;
    dep.textContent = ouvert ? 'Réduire ▴' : 'Lire la suite ▾';
    if (!ouvert) z.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const pe = e.target.closest('[data-plein-ecran]');
  if (pe) { e.stopPropagation(); ouvrirLecturePleine(pe.closest('.pub-texte-zone')); }
}, true);
function ouvrirLecturePleine(zone) {
  const carte = zone.closest('[data-pub], .carte, article');
  const auteur = carte?.querySelector('.nom-auteur')?.textContent || '';
  const date = carte?.querySelector('.pub-entete .doux.petit')?.textContent || '';
  document.querySelector('#lecture-pleine')?.remove();
  const el = document.createElement('div');
  el.id = 'lecture-pleine';
  el.innerHTML = `<div class="lp-barre">
      <button class="lp-btn" data-lp="fermer" aria-label="Fermer">✕</button>
      <div class="lp-titre"><b>${esc(auteur)}</b><small>${esc(date)}</small></div>
      <button class="lp-btn" data-lp="moins" aria-label="Texte plus petit">A−</button><button class="lp-btn" data-lp="plus" aria-label="Texte plus grand">A+</button>
    </div>
    <div class="lp-corps"><div class="lp-texte" style="font-size:${lecturePleine.taille}px">${zone.querySelector('.pub-texte').innerHTML}</div>
      <button class="btn secondaire plein lp-fin" data-lp="fermer">✕ Fermer la lecture</button></div>`;
  document.body.appendChild(el);
  document.body.classList.add('sans-defilement');
  history.pushState({ lecturePleine: true }, ''); lecturePleine.ouvert = true;
  el.onclick = (ev) => {
    const b = ev.target.closest('[data-lp]'); if (!b) return;
    if (b.dataset.lp === 'fermer') return fermerLecturePleine();
    lecturePleine.taille = Math.max(14, Math.min(30, lecturePleine.taille + (b.dataset.lp === 'plus' ? 2 : -2)));
    el.querySelector('.lp-texte').style.fontSize = lecturePleine.taille + 'px';
    try { localStorage.setItem('mw-taille-lecture', lecturePleine.taille); } catch (_) {}
  };
}
function fermerLecturePleine(depuisRetour = false) {
  document.querySelector('#lecture-pleine')?.remove();
  document.body.classList.remove('sans-defilement');
  if (lecturePleine.ouvert && !depuisRetour) { lecturePleine.ouvert = false; history.back(); }
  lecturePleine.ouvert = false;
}
window.addEventListener('popstate', () => { if (lecturePleine.ouvert) fermerLecturePleine(true); });

// =========================================================
// RÉACTIONS : toucher le cœur = ♥ ; appui long = choisir 😭 🤣 🎂 🫣 🙏 😡
// =========================================================
const REACTIONS = ['❤️', '😭', '🤣', '🎂', '🫣', '🙏', '😡'];
const mesReactions = new Map();   // publication → ma réaction
let reactionVoulue = null;
const reactionAuto = (id) => { const r = reactionVoulue || '❤️'; reactionVoulue = null; mesReactions.set(id, r); return r; };
function iconeJaime(id, aime, plein = false) {
  if (!aime) return '♡';
  const r = mesReactions.get(id) || '❤️';
  return r === '❤️' ? (plein ? '♥' : '<span class="aime">♥</span>') : `<span class="emoji-reaction">${r}</span>`;
}
(function reactionsAppuiLong() {
  let minuteur = null, cible = null, x0 = 0, y0 = 0, ignorerClic = false;
  const boutonDe = (el) => el?.closest?.('[data-jaime], [data-lv="jaime"]');
  const pubDe = (b) => b.closest('[data-pub]')?.dataset.pub || (b.matches('[data-lv="jaime"]') ? lecteurVideos.courant?.id : null);
  document.addEventListener('pointerdown', (e) => {
    const b = boutonDe(e.target); if (!b || e.target.closest('[data-lv-qui]')) return;
    cible = b; x0 = e.clientX; y0 = e.clientY;
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { ignorerClic = true; ouvrirReactions(b); try { navigator.vibrate?.(25); } catch (_) {} }, 450);
  }, true);
  const annuler = () => { clearTimeout(minuteur); minuteur = null; };
  document.addEventListener('pointerup', annuler, true);
  document.addEventListener('pointercancel', annuler, true);
  document.addEventListener('pointermove', (e) => { if (minuteur && Math.hypot(e.clientX - x0, e.clientY - y0) > 12) annuler(); }, true);
  document.addEventListener('contextmenu', (e) => { if (boutonDe(e.target)) e.preventDefault(); }, true);
  // Après un appui long, le « clic » qui suit ne doit pas retirer le cœur
  document.addEventListener('click', (e) => { if (ignorerClic && boutonDe(e.target)) { e.stopPropagation(); e.preventDefault(); } ignorerClic = false; }, true);
  function ouvrirReactions(b) {
    const id = pubDe(b); if (!id) return;
    document.querySelector('.choix-reactions')?.remove();
    const r = b.getBoundingClientRect();
    const barre = document.createElement('div');
    barre.className = 'choix-reactions';
    barre.innerHTML = REACTIONS.map((x) => `<button data-reac="${x}" class="${mesReactions.get(id) === x ? 'choisie' : ''}" aria-label="Réagir ${x}">${x}</button>`).join('');
    document.body.appendChild(barre);
    const l = barre.offsetWidth, h = barre.offsetHeight;
    barre.style.left = Math.max(8, Math.min(window.innerWidth - l - 8, r.left + r.width / 2 - l / 2)) + 'px';
    barre.style.top = Math.max(8, r.top - h - 10) + 'px';
    const fermer = (ev) => { if (!barre.contains(ev.target)) { barre.remove(); document.removeEventListener('pointerdown', fermer, true); } };
    setTimeout(() => document.addEventListener('pointerdown', fermer, true), 0);
    barre.onclick = async (ev) => {
      const choix = ev.target.closest('[data-reac]')?.dataset.reac; if (!choix) return;
      barre.remove(); document.removeEventListener('pointerdown', fermer, true);
      if (mesReactions.has(id)) {
        // Déjà réagi : on change seulement l'émoji
        if (mesReactions.get(id) === choix) return;
        const { error } = await sb.from('publication_jaimes').update({ reaction: choix }).eq('publication_id', id).eq('profil_id', etat.session.user.id);
        if (error) return erreur(error);
        mesReactions.set(id, choix);
        document.querySelectorAll(`[data-pub="${id}"] [data-jaime]`).forEach((c) => { c.innerHTML = iconeJaime(id, true); });
        if (lecteurVideos.courant?.id === id) { const s = document.querySelector('#lecteur-videos [data-lv="jaime"] span'); if (s) s.innerHTML = iconeJaime(id, true, true); }
      } else {
        // Pas encore réagi : le clic normal ajoute la réaction choisie
        reactionVoulue = choix; ignorerClic = false;
        b.click();
      }
    };
  }
})();

// =========================================================
// 🔥 FLAMMES : photo + texte ou courte vidéo (30 s), qui s'éteignent après 24 h
// =========================================================
const FLAMME_VIDEO_MAX = 30, FLAMME_SEQUENCES = 5, FLAMME_PHOTO_MS = 6000, FLAMME_PHOTO_SON_MS = 15000;   // photo avec un son : 15 s   // vidéo longue : jusqu'à 5 flammes de 30 s
const urlFlamme = (c) => sb.storage.from('flammes').getPublicUrl(c).data.publicUrl;
var flammes = { groupes: [], vues: new Set(), aimes: new Set(), ouvert: false, g: 0, i: 0, minuterie: null, pause: false, debut: 0, reste: 0, musique: false };
async function chargerFlammes() {
  const uid = etat.session.user.id;
  const [{ data, error }, { data: vues }, { data: aimes }] = await Promise.all([
    sb.from('flammes').select('*, profils!profil_id(nom_complet, photo_path)').gt('expire_le', new Date().toISOString()).order('cree_le'),
    sb.from('flammes_vues').select('flamme_id').eq('profil_id', uid),
    sb.from('flammes_jaimes').select('flamme_id').eq('profil_id', uid)]);
  if (error) throw error;
  flammes.aimes = new Set((aimes || []).map((v) => v.flamme_id));
  flammes.vues = new Set((vues || []).map((v) => v.flamme_id));
  const parMembre = new Map();
  (data || []).filter((f) => !mesBlocages.has(f.profil_id)).forEach((f) => {
    if (!parMembre.has(f.profil_id)) parMembre.set(f.profil_id, { profil_id: f.profil_id, nom: f.profils?.nom_complet || 'Membre', photo: f.profils?.photo_path, liste: [] });
    parMembre.get(f.profil_id).liste.push(f);
  });
  const groupes = [...parMembre.values()];
  groupes.forEach((g) => { g.nonVues = g.profil_id !== uid && g.liste.some((f) => !flammes.vues.has(f.id)); g.derniere = g.liste[g.liste.length - 1].cree_le; });
  // Les miennes d'abord, puis celles pas encore vues (les plus récentes en premier), puis les déjà vues
  groupes.sort((a, b) => (b.profil_id === uid) - (a.profil_id === uid) || b.nonVues - a.nonVues || new Date(b.derniere) - new Date(a.derniere));
  flammes.groupes = groupes;
  return groupes;
}
async function bandeFlammes(zone) {
  if (!zone) return;
  let groupes = [];
  try { groupes = await chargerFlammes(); } catch (e) { console.warn('flammes', e); }
  const uid = etat.session.user.id;
  const prenom = (n) => esc((n || '').trim().split(/\s+/)[0] || 'Membre');
  zone.innerHTML = `<div class="bande-flammes">
    <button class="flamme-rond ajout" id="allumer-flamme" aria-label="Allumer une flamme">
      <span class="fr-cercle">${avatar(etat.profil?.nom_complet, etat.profil?.photo_path, 'avatar')}<span class="fr-plus">＋</span></span>
      <span class="fr-nom">🔥 Allumer</span></button>
    ${groupes.map((g, k) => `<button class="flamme-rond ${g.profil_id === uid ? 'mienne' : g.nonVues ? 'non-vue' : 'deja-vue'}" data-groupe="${k}">
      <span class="fr-cercle">${avatar(g.nom, g.photo, 'avatar')}${g.liste.length > 1 ? `<span class="fr-nb">${g.liste.length}</span>` : ''}</span>
      <span class="fr-nom">${g.profil_id === uid ? 'Moi' : prenom(g.nom)}</span></button>`).join('')}
    ${groupes.length ? '' : '<span class="doux petit fr-vide">🔥 Allumez la première flamme : une photo ou une courte vidéo, visible 24 h.</span>'}
  </div>`;
  $('#allumer-flamme').onclick = () => allumerFlamme();
  zone.querySelectorAll('[data-groupe]').forEach((b) => { b.onclick = () => ouvrirFlammes(Number(b.dataset.groupe)); });
}
function allumerFlamme() {
  let fichier = null, genre = null;
  ouvrirModale(`<h2 style="margin-top:0">🔥 Allumer une flamme</h2>
    <p class="doux petit" style="margin-top:0">Une photo, une vidéo, ou simplement un texte. Une vidéo longue est découpée en flammes de ${FLAMME_VIDEO_MAX} secondes (${FLAMME_SEQUENCES} au plus), qui se suivent. Tous les croyants la voient pendant 24 h, puis elle s'éteint d'elle-même.</p>
    <div class="boutons" style="margin-bottom:10px">
      <label class="btn secondaire">📷 Photo<input type="file" id="fl-photo" accept="image/*" hidden></label>
      <label class="btn secondaire">🎬 Vidéo<input type="file" id="fl-video" accept="video/*" hidden></label>
    </div>
    <div id="fl-apercu" class="fl-apercu"></div>
    <div class="fl-son-zone"><button type="button" class="btn secondaire plein" id="fl-son-btn">🎵 Ajouter un son</button><div id="fl-son-panneau" class="fl-son-panneau" hidden></div></div>
    <textarea id="fl-legende" maxlength="300" rows="3" placeholder="Votre texte (facultatif) : un verset, une pensée, un témoignage…"></textarea>
    <p class="doux petit" id="fl-compte" style="text-align:right;margin:2px 0 8px">0/300</p>
    <button class="btn plein" id="fl-allumer">🔥 Allumer</button>
    <button class="btn secondaire plein" style="margin-top:8px" data-fermer>Annuler</button>`);
  const pret = () => {};   // le bouton reste actif : on explique ce qui manque au moment d'allumer
  const son = { choix: null };   // { titre_id, nom, debut } ou { style, nom }
  brancherChoixSon(son);
  $('#fl-legende').oninput = () => { $('#fl-compte').textContent = `${$('#fl-legende').value.length}/300`; };
  $('#fl-photo').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    fichier = await reduireImage(f); genre = 'photo';
    if (fichier.size > 5 * 1024 * 1024) { fichier = null; pret(); return toast('Photo trop lourde (5 Mo max.).', true); }
    $('#fl-apercu').innerHTML = `<img src="${URL.createObjectURL(fichier)}" alt="">`; pret();
  };
  $('#fl-video').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('#fl-apercu').innerHTML = '<p class="doux petit">Lecture de la vidéo…</p>';
    let copie;
    try { copie = f.size <= 150 * 1024 * 1024 ? new File([await f.arrayBuffer()], f.name || 'video.mp4', { type: f.type || 'video/mp4' }) : f; }
    catch (_) { $('#fl-apercu').innerHTML = ''; return toast('Impossible de lire cette vidéo. Choisissez-la de nouveau.', true); }
    const { d } = await dureeVideo(copie);
    const longue = d > FLAMME_VIDEO_MAX + 1;
    fichier = copie; genre = 'video'; fichier.duree = d;
    $('#fl-apercu').innerHTML = `<video src="${URL.createObjectURL(copie)}" muted playsinline autoplay loop></video><span class="doux petit">${longue ? `<span id="fl-decoupe">${texteDecoupage(d)}</span>` : `${Math.round(d || 0)} s · ${(copie.size / 1048576).toFixed(1).replace('.', ',')} Mo`}</span>`;
    if (longue) {   // le croyant choisit à partir d'où découper
      fichier.debut = 0;
      $('#fl-apercu').insertAdjacentHTML('beforeend', `<label class="petit fl-debut">▶ Début du découpage : <b id="fl-debut-val">0:00</b>
        <input type="range" id="fl-debut" min="0" max="${Math.max(0, Math.floor(d - 1))}" step="1" value="0"></label>`);
      const ap = $('#fl-apercu video');
      $('#fl-debut').oninput = (ev) => {
        const t = Number(ev.target.value); fichier.debut = t;
        $('#fl-debut-val').textContent = duree(t);
        $('#fl-decoupe').innerHTML = texteDecoupage(d, t);
        try { ap.currentTime = t; ap.play().catch(() => {}); } catch (_) {}
      };
    }
    pret();
  };
  $('#fl-allumer').onclick = async (e) => {
    const b = e.currentTarget, uid = etat.session.user.id;
    let legende = $('#fl-legende').value.trim() || null;
    if (!fichier && !legende) return toast('Choisissez une photo ou une vidéo, ou écrivez un texte.', true);
    if (!fichier) {   // texte seul : il devient une image (texte blanc sur fond de couleur)
      fichier = await imageTexteFlamme(legende); genre = 'photo'; legende = null;
    }
    b.disabled = true; b.textContent = 'Envoi…';
    let chemin = null;
    try {
      if (genre === 'video' && fichier.duree > FLAMME_VIDEO_MAX + 1) {   // vidéo longue : plusieurs flammes qui se suivent
        arreterApercuSon();
        await allumerFlammesSequences(fichier, legende, fichier.debut || 0, son.choix);
        fermerModale(); bandeFlammes($('#zone-flammes'));
        return;
      }
      if (genre === 'video') {
        const duree = fichier.duree;
        chemin = await envoyerVideoPub(fichier, b, { seau: 'flammes', dureeMax: FLAMME_VIDEO_MAX });
        ouvrirModale('<p class="doux">🔥 Allumage de la flamme…</p>');
        var ligne = { media_path: chemin, media_type: 'video', legende, duree_sec: Number.isFinite(duree) ? Math.min(FLAMME_VIDEO_MAX, Math.round(duree * 10) / 10) : null };
      } else {
        chemin = `${uid}/${Date.now()}.${fichier.type === 'image/png' ? 'png' : fichier.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const { error: eu } = await sb.storage.from('flammes').upload(chemin, fichier, { contentType: fichier.type || 'image/jpeg' });
        if (eu) { chemin = null; throw new Error(/fetch|network/i.test(eu.message) ? 'La photo n\'a pas pu être envoyée (connexion coupée). Réessayez.' : eu.message); }
        var ligne = { media_path: chemin, media_type: 'photo', legende };
      }
      Object.assign(ligne, champsSon(son.choix));
      arreterApercuSon();
      const { error } = await sb.from('flammes').insert(ligne);
      if (error) throw error;
      fermerModale(); toast('🔥 Votre flamme est allumée pour 24 h.');
      bandeFlammes($('#zone-flammes'));
    } catch (err) {
      if (chemin) sb.storage.from('flammes').remove([chemin]);
      if (!$('#fl-allumer')) fermerModale();
      erreur(err);
      if ($('#fl-allumer')) { b.disabled = false; b.textContent = '🔥 Allumer'; }
    }
  };
}
// ===== 🎵 Son d'une flamme : une chanson MongongoWay, ou une radio gospel internationale (en direct) =====
const STYLES_SON_FLAMME = () => STYLES_FOND.filter((x) => x.q);
const champsSon = (c) => !c ? { son_titre_id: null, son_style: null, son_debut: 0 }
  : c.titre_id ? { son_titre_id: c.titre_id, son_style: null, son_debut: Math.round(c.debut || 0) } : { son_titre_id: null, son_style: c.style, son_debut: 0 };
const apercuSon = { audio: null };
function arreterApercuSon() { try { apercuSon.audio?.pause(); } catch (_) {} apercuSon.audio = null; }
const stationsCache = new Map();
async function urlRadioStyle(id) {
  if (!stationsCache.has(id)) { const st = STYLES_FOND.find((x) => x.id === id); stationsCache.set(id, st ? await stationsDuStyle(st) : []); }
  return stationsCache.get(id);
}
function brancherChoixSon(son) {
  const pan = $('#fl-son-panneau'), btn = $('#fl-son-btn');
  // Le son s'arrête quand on ferme la fenêtre
  new MutationObserver((_, o) => { if ($('#modale').classList.contains('cache') || !$('#fl-son-btn')) { arreterApercuSon(); o.disconnect(); } })
    .observe($('#modale'), { attributes: true, childList: true, subtree: false });
  const majBouton = () => {
    btn.innerHTML = son.choix ? `🎵 ${esc(son.choix.nom)} <span class="doux petit">· changer</span>` : '🎵 Ajouter un son';
    btn.classList.toggle('choisi', !!son.choix);
  };
  let onglet = 'mongongo', recherche = '';
  const jouer = (url, debut = 0) => {
    arreterApercuSon();
    const a = new Audio(); a.src = url; apercuSon.audio = a;
    a.onloadedmetadata = () => { try { if (debut) a.currentTime = debut; } catch (_) {} };
    a.play().catch(() => {});
    return a;
  };
  const dessiner = async () => {
    pan.innerHTML = `<div class="fl-son-onglets">
        <button type="button" class="${onglet === 'mongongo' ? 'actif' : ''}" data-onglet="mongongo">🎶 MongongoWay</button>
        <button type="button" class="${onglet === 'gospel' ? 'actif' : ''}" data-onglet="gospel">🌍 Gospel international</button>
        <button type="button" class="${!son.choix ? 'actif' : ''}" data-sans>🔇 Sans son</button></div>
      <div id="fl-son-contenu"><p class="doux petit">Chargement…</p></div>`;
    $$('[data-onglet]', pan).forEach((b) => b.onclick = () => { onglet = b.dataset.onglet; dessiner(); });
    $('[data-sans]', pan).onclick = () => { son.choix = null; arreterApercuSon(); majBouton(); pan.hidden = true; };
    const z = $('#fl-son-contenu', pan);
    if (onglet === 'mongongo') {
      const cat = (await chargerCatalogue()).filter((t) => t.audio_path);
      const filtre = () => {
        const q = recherche.toLowerCase();
        const l = cat.filter((t) => !q || `${t.titre} ${t.artistes?.nom_scene || ''}`.toLowerCase().includes(q)).slice(0, 40);
        $('#fl-son-liste', z).innerHTML = l.map((t) => `<button type="button" class="fl-son-ligne ${son.choix?.titre_id === t.id ? 'actif' : ''}" data-titre="${t.id}">
          <b>${esc(t.titre)}</b><span class="doux petit">${esc(t.artistes?.nom_scene || '')}</span></button>`).join('') || '<p class="doux petit">Aucune chanson trouvée.</p>';
        $$('[data-titre]', z).forEach((b) => b.onclick = async () => {
          const t = cat.find((x) => x.id === b.dataset.titre);
          son.choix = { titre_id: t.id, nom: `${t.titre}${t.artistes?.nom_scene ? ' — ' + t.artistes.nom_scene : ''}`, debut: 0 };
          majBouton(); filtre();
          let url; try { url = await urlAudio(t); } catch (_) { return toast('Écoute impossible pour cette chanson.', true); }
          const a = jouer(url, 0);
          $('#fl-son-debut-zone', z).innerHTML = `<label class="petit">▶ L'extrait commence à <b id="fl-son-debut-val">0:00</b>
            <input type="range" id="fl-son-debut" min="0" max="${Math.max(0, Math.floor((t.duree_sec || 240) - 15))}" step="1" value="0" style="width:100%"></label>`;
          a.addEventListener('loadedmetadata', () => { const r = $('#fl-son-debut'); if (r && a.duration) r.max = Math.max(0, Math.floor(a.duration - 15)); });
          $('#fl-son-debut').oninput = (e) => { const v = Number(e.target.value); son.choix.debut = v; $('#fl-son-debut-val').textContent = duree(v); try { a.currentTime = v; a.play().catch(() => {}); } catch (_) {} };
        });
      };
      z.innerHTML = `<input id="fl-son-q" placeholder="🔎 Chercher une chanson ou un artiste" value="${esc(recherche)}" autocomplete="off">
        <div id="fl-son-liste" class="fl-son-liste"></div><div id="fl-son-debut-zone"></div>`;
      $('#fl-son-q', z).oninput = (e) => { recherche = e.target.value; filtre(); };
      filtre();
    } else {
      z.innerHTML = `<p class="doux petit" style="margin:4px 0 8px">Une <b>radio gospel en direct</b> accompagne votre flamme : la chanson entendue est celle que la radio diffuse à ce moment-là.</p>
        <div class="fl-son-styles">${STYLES_SON_FLAMME().map((x) => `<button type="button" class="btn petit ${son.choix?.style === x.id ? '' : 'secondaire'}" data-style="${x.id}">${esc(x.nom)}</button>`).join('')}</div>`;
      $$('[data-style]', z).forEach((b) => b.onclick = async () => {
        const st = STYLES_FOND.find((x) => x.id === b.dataset.style);
        son.choix = { style: st.id, nom: `Radio gospel · ${st.nom}` }; majBouton(); dessiner();
        const stations = await urlRadioStyle(st.id);
        if (!stations.length) return toast('Aucune radio disponible pour ce style en ce moment.', true);
        let i = 0; const essayer = () => { const s2 = stations[i++]; if (!s2) return; const a = jouer(s2.url); a.onerror = essayer; };
        essayer();
      });
    }
  };
  btn.onclick = () => { pan.hidden = !pan.hidden; if (!pan.hidden) dessiner(); else arreterApercuSon(); };
}
// Lecture du son pendant qu'on regarde une flamme
async function lancerSonFlamme(f) {
  arreterSonFlamme();
  if (!f.son_titre_id && !f.son_style) return;
  const jeton = (flammes.jetonSon = (flammes.jetonSon || 0) + 1);
  const jouer = (url, debut = 0, suivant = null) => {
    if (jeton !== flammes.jetonSon) return;
    const a = new Audio(); a.src = url; flammes.son = a;
    a.onloadedmetadata = () => { try { if (debut) a.currentTime = debut; } catch (_) {} };
    if (suivant) a.onerror = suivant;
    if (!flammes.pause) a.play().catch(() => {});
  };
  try {
    if (f.son_titre_id) {
      let t = (await chargerCatalogue()).find((x) => x.id === f.son_titre_id);
      if (!t) ({ data: t } = await sb.from('titres').select('id, audio_path, video_path').eq('id', f.son_titre_id).maybeSingle());
      if (t) jouer(await urlAudio(t), f.son_debut || 0);
    } else {
      const stations = await urlRadioStyle(f.son_style); let i = 0;
      const essayer = () => { const s2 = stations[i++]; if (s2) jouer(s2.url, 0, essayer); };
      essayer();
    }
  } catch (_) { /* son facultatif */ }
}
function arreterSonFlamme() {
  flammes.jetonSon = (flammes.jetonSon || 0) + 1;
  if (flammes.son) { try { flammes.son.pause(); flammes.son.removeAttribute('src'); flammes.son.load(); } catch (_) {} }
  flammes.son = null;
}
async function nomSonFlamme(f) {
  if (f.son_style) return `🌍 Radio gospel · ${STYLES_FOND.find((x) => x.id === f.son_style)?.nom || ''}`;
  const t = (await chargerCatalogue()).find((x) => x.id === f.son_titre_id);
  return t ? `🎵 ${t.titre}${t.artistes?.nom_scene ? ' — ' + t.artistes.nom_scene : ''}` : '🎵 Musique MongongoWay';
}
// Flamme « texte seul » : on dessine le texte au centre d'une image verticale colorée
async function imageTexteFlamme(texte) {
  const W = 1080, H = 1920, fonds = ['#1f3a46', '#3a2470', '#6b3f8f', '#14532d', '#7c2d12', '#1e3a8a', '#141022'];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H); const f = fonds[Math.floor(Math.random() * fonds.length)];
  g.addColorStop(0, f); g.addColorStop(1, '#0d0a18'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  try { await document.fonts?.ready; } catch (_) {}
  const police = getComputedStyle(document.body).fontFamily || 'sans-serif';
  let taille = texte.length < 60 ? 84 : texte.length < 140 ? 68 : 54;
  const couper = () => {
    ctx.font = `700 ${taille}px ${police}`;
    const lignes = [];
    for (const par of texte.split(/\n/)) {
      let l = '';
      for (const mot of par.split(/\s+/)) { const t = l ? l + ' ' + mot : mot; if (ctx.measureText(t).width > W - 160 && l) { lignes.push(l); l = mot; } else l = t; }
      lignes.push(l);
    }
    return lignes;
  };
  let lignes = couper();
  while (lignes.length * taille * 1.3 > H - 400 && taille > 34) { taille -= 4; lignes = couper(); }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const h = lignes.length * taille * 1.3; let y = (H - h) / 2 + taille * 0.65;
  for (const l of lignes) { ctx.fillText(l, W / 2, y); y += taille * 1.3; }
  ctx.font = `500 34px ${police}`; ctx.fillStyle = 'rgba(232,176,75,.9)'; ctx.fillText('🔥 MongongoWay', W / 2, H - 120);
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return new File([b], 'flamme-texte.jpg', { type: 'image/jpeg' });
}
function nbSequences(d, debut = 0) { return Math.max(1, Math.min(FLAMME_SEQUENCES, Math.ceil((d - debut - 1) / FLAMME_VIDEO_MAX))); }
function texteDecoupage(d, debut = 0) {
  const n = nbSequences(d, debut), fin = Math.min(d, debut + FLAMME_VIDEO_MAX * FLAMME_SEQUENCES);
  return `✂ Vidéo de ${duree(Math.round(d))} : on garde de <b>${duree(Math.round(debut))}</b> à <b>${duree(Math.round(fin))}</b>, découpé en <b>${n} flamme${n > 1 ? 's' : ''}</b> de ${FLAMME_VIDEO_MAX} s qui se suivent.`;
}
// Vidéo longue : découpage en séquences de 30 s, envoi de chacune, puis une flamme par séquence (dans l'ordre)
async function allumerFlammesSequences(fichier, legende, debut = 0, choixSon = null) {
  const infos = await dureeVideo(fichier);
  let ecranAllume = null; try { ecranAllume = await navigator.wakeLock?.request('screen'); } catch (_) {}
  const nPrevu = nbSequences(infos.d, debut);
  ouvrirModale(`<h3 style="margin-top:0">✂ Découpage en ${nPrevu} flammes…</h3>
    <p class="doux petit">La vidéo est rejouée en silence pour être découpée en séquences de ${FLAMME_VIDEO_MAX} secondes : comptez ${duree(Math.round(Math.min(infos.d - debut, FLAMME_VIDEO_MAX * FLAMME_SEQUENCES)))}. Gardez l'écran allumé et restez sur cette page.</p>
    <div class="jauge" style="height:10px"><span id="jauge-video" style="width:0%"></span></div><p class="doux petit" id="txt-video" style="text-align:center">0 %</p>`);
  const chemins = [], ids = [];
  try {
    let seqs;
    try {
      seqs = await decouperVideo(fichier, infos, (x) => { const j = $('#jauge-video'); if (j) j.style.width = Math.round(x * 100) + '%'; const t = $('#txt-video'); if (t) t.textContent = Math.round(x * 100) + ' %'; }, FLAMME_VIDEO_MAX, FLAMME_SEQUENCES, debut);
    } catch (e) {
      // Téléphone incapable de découper : une seule flamme avec le début de la vidéo (la lecture s'arrête à 30 s)
      if (!/ne sait pas/.test(e.message)) throw e;
      const chemin = await envoyerVideoPub(fichier, null, { seau: 'flammes', dureeMax: FLAMME_VIDEO_MAX, couper: FLAMME_VIDEO_MAX });
      chemins.push(chemin);
      const { error } = await sb.from('flammes').insert({ media_path: chemin, media_type: 'video', legende, duree_sec: FLAMME_VIDEO_MAX });
      if (error) throw error;
      toast('🔥 Flamme allumée avec les 30 premières secondes (ce téléphone ne sait pas découper la vidéo).');
      return;
    }
    if (!seqs.length) throw new Error('Le découpage de la vidéo a échoué. Réessayez.');
    const n = seqs.length;
    ouvrirModale(`<h3 style="margin-top:0">🔥 Envoi des ${n} flammes…</h3><p class="doux" id="fl-envoi">Préparation…</p>`);
    const suivi = $('#fl-envoi');
    for (let i = 0; i < n; i++) {
      const q = seqs[i];
      chemins.push(await televerserVideo(q.blob, q.type, q.ext, 'flammes', suivi, `Flamme ${i + 1}/${n} :`));
    }
    for (let i = 0; i < n; i++) {   // une par une : elles s'affichent dans l'ordre
      const leg = n > 1 ? `${legende ? legende.slice(0, 290) + ' ' : ''}(${i + 1}/${n})` : legende;
      // le son continue d'une flamme à l'autre : chaque séquence reprend 30 s plus loin dans la chanson
      const cs = champsSon(choixSon); if (cs.son_titre_id) cs.son_debut = (cs.son_debut || 0) + i * FLAMME_VIDEO_MAX;
      const { data, error } = await sb.from('flammes').insert({ media_path: chemins[i], media_type: 'video', legende: leg, duree_sec: Math.round(seqs[i].duree * 10) / 10, ...cs }).select('id').single();
      if (error) throw error;
      ids.push(data.id);
    }
    toast(`🔥 ${n} flammes allumées pour 24 h : elles se suivent.`);
  } catch (err) {
    if (ids.length) await sb.from('flammes').delete().in('id', ids);
    if (chemins.length) sb.storage.from('flammes').remove(chemins);
    throw err;
  } finally { try { ecranAllume?.release(); } catch (_) {} }
}
function ouvrirFlammes(g) {
  if (!flammes.groupes[g]) return;
  flammes.g = g;
  const gr = flammes.groupes[g], uid = etat.session.user.id;
  // On commence à la première flamme pas encore vue
  flammes.i = gr.profil_id === uid ? 0 : Math.max(0, gr.liste.findIndex((f) => !flammes.vues.has(f.id)));
  if (!flammes.ouvert) {
    history.pushState({ flammes: true }, ''); flammes.ouvert = true;
    flammes.musique = !audio.paused;
    document.body.classList.add('sans-defilement');
    document.body.insertAdjacentHTML('beforeend', '<div id="flamme-plein" class="flamme-plein"></div>');
  }
  afficherFlamme();
}
function fermerFlammes(depuisRetour = false) {
  clearTimeout(flammes.minuterie);
  arreterSonFlamme();
  const el = $('#flamme-plein'); if (el) { el.querySelector('video')?.pause(); el.remove(); }
  document.body.classList.remove('sans-defilement');
  if (flammes.ouvert && !depuisRetour) { flammes.ouvert = false; history.back(); }
  flammes.ouvert = false;
  if (flammes.musique && audio.paused && etat.enCours) audio.play().catch(() => {});
  if ($('#zone-flammes')) bandeFlammes($('#zone-flammes'));
}
window.addEventListener('popstate', () => { if (flammes.ouvert) fermerFlammes(true); });
function flammeSuivante(sens = 1) {
  clearTimeout(flammes.minuterie);
  const gr = flammes.groupes[flammes.g];
  let i = flammes.i + sens, g = flammes.g;
  if (i >= gr.liste.length) { g++; i = 0; }
  else if (i < 0) { g--; if (g >= 0) i = flammes.groupes[g].liste.length - 1; else { g = 0; i = 0; } }
  if (g >= flammes.groupes.length) return fermerFlammes();
  flammes.g = g; flammes.i = i;
  afficherFlamme();
}
function lancerMinuterieFlamme(ms) {
  clearTimeout(flammes.minuterie);
  flammes.debut = Date.now(); flammes.reste = ms;
  const barre = $('#flamme-plein .fp-barres span.actif i');
  if (barre) { barre.style.transition = 'none'; barre.style.width = barre.dataset.fait || '0%'; void barre.offsetWidth; barre.style.transition = `width ${ms}ms linear`; barre.style.width = '100%'; }
  flammes.minuterie = setTimeout(() => flammeSuivante(1), ms);
}
function pauseFlamme(oui) {
  const el = $('#flamme-plein'); if (!el) return;
  const v = el.querySelector('video'), barre = el.querySelector('.fp-barres span.actif i');
  if (oui && !flammes.pause) {
    flammes.pause = true;
    try { flammes.son?.pause(); } catch (_) {}
    if (v) v.pause();
    else {
      clearTimeout(flammes.minuterie);
      flammes.reste = Math.max(0, flammes.reste - (Date.now() - flammes.debut));
      if (barre) { const w = getComputedStyle(barre).width, tot = getComputedStyle(barre.parentElement).width; barre.style.transition = 'none'; barre.style.width = w; barre.dataset.fait = (parseFloat(w) / parseFloat(tot) * 100) + '%'; }
    }
  } else if (!oui && flammes.pause) {
    flammes.pause = false;
    flammes.son?.play().catch(() => {});
    if (v) v.play().catch(() => {});
    else lancerMinuterieFlamme(flammes.reste);
  }
}
function afficherFlamme() {
  const el = $('#flamme-plein'); if (!el) return;
  const gr = flammes.groupes[flammes.g], f = gr.liste[flammes.i], uid = etat.session.user.id;
  const mienne = gr.profil_id === uid, peutEteindre = mienne || estAdmin() || estModerateur();
  flammes.pause = false;
  el.innerHTML = `
    <div class="fp-barres">${gr.liste.map((x, k) => `<span class="${k === flammes.i ? 'actif' : ''}"><i style="width:${k < flammes.i ? '100%' : '0%'}"></i></span>`).join('')}</div>
    <div class="fp-tete">
      <a class="fp-auteur" href="#/membre/${gr.profil_id}" data-fp-membre>${avatar(gr.nom, gr.photo, 'avatar petit-avatar')}<span><b>${esc(gr.nom)}</b><small>🔥 ${depuisLe(f.cree_le)}</small></span></a>
      <button class="fp-btn" id="fp-fermer" aria-label="Fermer">✕</button>
    </div>
    <div class="fp-media">${f.media_type === 'video'
      ? `<video src="${esc(urlFlamme(f.media_path))}" playsinline autoplay preload="auto"></video>`
      : `<img src="${esc(urlFlamme(f.media_path))}" alt="">`}</div>
    <div class="fp-zone gauche" data-fp="-1"></div><div class="fp-zone droite" data-fp="1"></div>
    ${f.son_titre_id || f.son_style ? '<div class="fp-son" id="fp-son">🎵 …</div>' : ''}
    ${f.legende ? `<div class="fp-legende">${esc(f.legende)}</div>` : ''}
    <div class="fp-pied">
      ${mienne ? '<button class="fp-btn large" id="fp-vues">👁 … vues</button>'
        : `<form class="fp-reponse" id="fp-reponse"><input id="fp-texte" maxlength="1000" placeholder="Répondre à ${esc((gr.nom || '').trim().split(/\s+/)[0] || 'ce croyant')}…" autocomplete="off" enterkeyhint="send"><button class="fp-envoyer" aria-label="Envoyer">➤</button></form>
           <button class="fp-btn fp-coeur ${flammes.aimes.has(f.id) ? 'aime' : ''}" id="fp-coeur" aria-label="J'aime">${flammes.aimes.has(f.id) ? '❤️' : '🤍'}</button>`}
      ${peutEteindre ? '<button class="fp-btn" id="fp-eteindre" aria-label="Éteindre cette flamme">🗑</button>' : ''}
    </div>`;
  // ❤ J'aime : visible seulement par l'auteur de la flamme
  $('#fp-coeur')?.addEventListener('click', async (e) => {
    const b = e.currentTarget, aime = !flammes.aimes.has(f.id);
    b.textContent = aime ? '❤️' : '🤍'; b.classList.toggle('aime', aime);
    if (aime) { flammes.aimes.add(f.id); b.classList.remove('bat'); void b.offsetWidth; b.classList.add('bat'); } else flammes.aimes.delete(f.id);
    const { error } = aime
      ? await sb.from('flammes_jaimes').upsert({ flamme_id: f.id, profil_id: uid }, { onConflict: 'flamme_id,profil_id', ignoreDuplicates: true })
      : await sb.from('flammes_jaimes').delete().eq('flamme_id', f.id).eq('profil_id', uid);
    if (error) { if (aime) flammes.aimes.delete(f.id); else flammes.aimes.add(f.id); b.textContent = !aime ? '❤️' : '🤍'; erreur(error); }
  });
  // Réponse : part dans la messagerie privée de l'auteur
  if ($('#fp-reponse')) {
    const champ = $('#fp-texte');
    champ.onfocus = () => pauseFlamme(true);
    champ.onblur = () => setTimeout(() => { if (!champ.value.trim() && document.activeElement !== champ) pauseFlamme(false); }, 150);
    $('#fp-reponse').onsubmit = async (e) => {
      e.preventDefault();
      const contenu = champ.value.trim(); if (!contenu) return;
      const btn = e.target.querySelector('button'); btn.disabled = true;
      const { error } = await sb.from('messages').insert({ expediteur_id: uid, destinataire_id: gr.profil_id, contenu,
        contexte_type: 'flamme', contexte_id: null, contexte_libelle: (f.legende || (f.media_type === 'video' ? '🎬 Vidéo' : '📷 Photo')).slice(0, 160) });
      btn.disabled = false;
      if (error) return erreur(error);
      champ.value = ''; champ.blur();
      toast(`💬 Envoyé dans la messagerie de ${(gr.nom || '').trim().split(/\s+/)[0]}.`);
      pauseFlamme(false);
    };
  }
  $('#fp-fermer').onclick = () => fermerFlammes();
  el.querySelector('[data-fp-membre]').onclick = (e) => { e.preventDefault(); fermerFlammes(); setTimeout(() => { location.hash = `#/membre/${gr.profil_id}`; }, 80); };
  // Toucher à gauche / à droite : précédente / suivante ; appui long : pause
  el.querySelectorAll('[data-fp]').forEach((z) => {
    let appui = 0, long = null;
    z.onpointerdown = () => { appui = Date.now(); long = setTimeout(() => pauseFlamme(true), 250); };
    z.onpointerup = () => { clearTimeout(long); if (Date.now() - appui < 250) flammeSuivante(Number(z.dataset.fp)); else pauseFlamme(false); };
    z.onpointerleave = () => { clearTimeout(long); if (flammes.pause) pauseFlamme(false); };
  });
  if (!mienne && !flammes.vues.has(f.id)) {
    flammes.vues.add(f.id);
    sb.from('flammes_vues').upsert({ flamme_id: f.id, profil_id: uid }, { onConflict: 'flamme_id,profil_id', ignoreDuplicates: true }).then(() => {});
  }
  if (mienne) {
    Promise.all([
      sb.from('flammes_vues').select('profil_id, vu_le, profils!profil_id(nom_complet, photo_path)').eq('flamme_id', f.id).order('vu_le', { ascending: false }),
      sb.from('flammes_jaimes').select('profil_id').eq('flamme_id', f.id)]).then(([{ data }, { data: jm }]) => {
      const b = $('#fp-vues'); if (!b) return;
      const liste = data || [], aiment = new Set((jm || []).map((x) => x.profil_id));
      liste.forEach((v) => { v.aime = aiment.has(v.profil_id); });
      liste.sort((x, y) => y.aime - x.aime);
      b.textContent = `👁 ${liste.length} vue${liste.length > 1 ? 's' : ''}${aiment.size ? ` · ❤️ ${aiment.size}` : ''}`;
      b.onclick = () => {
        pauseFlamme(true);
        const p = $('#flamme-plein');
        p.insertAdjacentHTML('beforeend', `<div class="fp-vues-liste"><div class="fp-vues-tete"><b>👁 Vue par ${liste.length} croyant${liste.length > 1 ? 's' : ''}${aiment.size ? ` · ❤️ ${aiment.size}` : ''}</b><button class="fp-btn" id="fp-vues-fermer">✕</button></div>
          ${liste.map((v) => `<div class="fp-vue">${avatar(v.profils?.nom_complet, v.profils?.photo_path, 'avatar petit-avatar')}<span>${esc(v.profils?.nom_complet || 'Membre')}${v.aime ? ' ❤️' : ''}</span><small class="doux">${depuisLe(v.vu_le)}</small></div>`).join('') || '<p class="doux">Personne ne l\'a encore vue.</p>'}</div>`);
        $('#fp-vues-fermer').onclick = () => { $('.fp-vues-liste')?.remove(); pauseFlamme(false); };
      };
    });
  }
  $('#fp-eteindre')?.addEventListener('click', () => {
    pauseFlamme(true);
    $('#flamme-plein').insertAdjacentHTML('beforeend', `<div class="fp-vues-liste"><b>🗑 Éteindre cette flamme ?</b><p class="doux">Elle disparaîtra tout de suite pour tout le monde.</p>
      <div class="boutons"><button class="btn secondaire" id="fp-non">Annuler</button><button class="btn danger" id="fp-oui">Éteindre</button></div></div>`);
    $('#fp-non').onclick = () => { $('.fp-vues-liste')?.remove(); pauseFlamme(false); };
    $('#fp-oui').onclick = async () => {
      const { error } = await sb.from('flammes').delete().eq('id', f.id);
      if (error) return erreur(error);
      toast('Flamme éteinte.');
      gr.liste.splice(flammes.i, 1);
      if (!gr.liste.length) { flammes.groupes.splice(flammes.g, 1); return fermerFlammes(); }
      flammes.i = Math.min(flammes.i, gr.liste.length - 1); afficherFlamme();
    };
  });
  const v = el.querySelector('video'), avecSon = !!(f.son_titre_id || f.son_style);
  if (avecSon) {
    if (!audio.paused) audio.pause();
    lancerSonFlamme(f);
    nomSonFlamme(f).then((n) => { const z = $('#fp-son'); if (z) z.textContent = n; });
    if (f.son_titre_id) $('#fp-son')?.addEventListener('click', () => { fermerFlammes(); setTimeout(() => { location.hash = '#/titre/' + f.son_titre_id; }, 80); });
  } else arreterSonFlamme();
  if (v) {
    if (!audio.paused) audio.pause();
    if (avecSon) v.muted = true;   // la musique choisie remplace le son de la vidéo
    clearTimeout(flammes.minuterie);
    const barre = el.querySelector('.fp-barres span.actif i');
    let passee = false;
    v.ontimeupdate = () => {
      const tot = Math.min(v.duration || FLAMME_VIDEO_MAX, FLAMME_VIDEO_MAX);
      if (barre && tot) { barre.style.transition = 'none'; barre.style.width = Math.min(100, v.currentTime / tot * 100) + '%'; }
      if (v.currentTime >= FLAMME_VIDEO_MAX && !passee) { passee = true; v.pause(); flammeSuivante(1); }   // jamais plus de ${FLAMME_VIDEO_MAX} s
    };
    v.onended = () => { if (!passee) { passee = true; flammeSuivante(1); } };
    v.onerror = () => lancerMinuterieFlamme(3000);
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  } else {
    const img = el.querySelector('.fp-media img');
    const go = () => lancerMinuterieFlamme(avecSon ? FLAMME_PHOTO_SON_MS : FLAMME_PHOTO_MS);
    if (img.complete) go(); else { img.onload = go; img.onerror = go; }
  }
}

// ---------- 📥 Morceau de chanson enregistré dans le téléphone (WAV), avec la signature sonore de MongongoWay ----------
const SR_SONNERIE = 44100, SIGNATURE_SEC = 1.6;
function dessinerSignature(ctx, t0 = 0) {
  // « Mongongo-Way » : trois notes montantes puis une cloche, toujours la même — on reconnaît la sonnerie MongongoWay
  const notes = [[659.25, 0, 0.32], [783.99, 0.16, 0.32], [987.77, 0.32, 0.36], [1318.51, 0.52, 1.0]];
  const sortie = ctx.createGain(); sortie.gain.value = 0.5; sortie.connect(ctx.destination);
  for (const [f, d, duree] of notes) {
    for (const [mult, vol] of [[1, 1], [2, 0.28], [3, 0.1]]) {   // timbre de cloche : fondamentale + harmoniques
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      const t = t0 + d;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + duree + 0.05);
    }
  }
}
function encoderWav(buffer) {
  const n = buffer.length, ch = buffer.numberOfChannels, sr = buffer.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const ecrire = (o, txt) => { for (let i = 0; i < txt.length; i++) out.setUint8(o + i, txt.charCodeAt(i)); };
  ecrire(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); ecrire(8, 'WAVE'); ecrire(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, sr, true);
  out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  ecrire(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const canaux = [...Array(ch)].map((_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, canaux[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}
async function rendreSonnerie(source, debut, longueur) {
  const total = SIGNATURE_SEC + longueur;
  const ctx = new OfflineAudioContext(1, Math.ceil(total * SR_SONNERIE), SR_SONNERIE);   // mono : fichier deux fois plus léger
  dessinerSignature(ctx, 0);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = source; src.connect(g).connect(ctx.destination);
  const t0 = SIGNATURE_SEC - 0.15, fin = t0 + longueur;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1, t0 + 1.2);   // entrée douce après la signature
  g.gain.setValueAtTime(1, fin - 2); g.gain.linearRampToValueAtTime(0, fin);              // sortie en fondu
  src.start(t0, debut, longueur);
  return encoderWav(await ctx.startRendering());
}
async function fabriquerSonnerie(t) {
  if (!t || !titreLibre(t)) return toast('Cette chanson est réservée aux abonnés Premium.', true);
  if (!window.OfflineAudioContext) return toast('Votre navigateur ne permet pas de fabriquer une sonnerie.', true);
  const fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  let lecteur = null, urlEssai = null, source = null, annule = false;
  const nettoyer = () => { lecteur?.pause(); if (urlEssai) URL.revokeObjectURL(urlEssai); urlEssai = null; };
  ouvrirModale(`<h2 style="margin-top:0">📥 Sonnerie pour le téléphone</h2>
    <p style="margin:0 0 4px"><b>${esc(t.titre)}</b> <span class="doux">· ${esc(t.artistes?.nom_scene || '')}</span></p>
    <div id="fab-zone"><p class="doux">⏳ Préparation de la chanson… <span id="fab-pct"></span></p><div class="progression"><div id="fab-barre" style="width:5%"></div></div></div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer id="fab-fermer">Fermer</button>`);
  const obs = new MutationObserver(() => { if ($('#modale').classList.contains('cache')) { annule = true; nettoyer(); obs.disconnect(); } });
  obs.observe($('#modale'), { attributes: true, attributeFilter: ['class'] });
  try {
    if (!audio.paused) audio.pause();
    const url = await urlAudio(t);
    const rep = await fetch(url);
    if (!rep.ok) throw new Error('Chanson introuvable (' + rep.status + ').');
    const taille = Number(rep.headers.get('content-length')) || 0, lecteurFlux = rep.body?.getReader?.();
    let octets;
    if (lecteurFlux && taille) {
      const morceaux = []; let recu = 0;
      for (;;) {
        const { done, value } = await lecteurFlux.read(); if (done) break;
        if (annule) { lecteurFlux.cancel(); return; }
        morceaux.push(value); recu += value.length;
        const pct = Math.min(95, Math.round(recu / taille * 90));
        if ($('#fab-barre')) { $('#fab-barre').style.width = pct + '%'; $('#fab-pct').textContent = pct + ' %'; }
      }
      octets = await new Blob(morceaux).arrayBuffer();
    } else octets = await rep.arrayBuffer();
    if (annule) return;
    if ($('#fab-pct')) $('#fab-pct').textContent = 'décodage…';
    source = await new OfflineAudioContext(2, SR_SONNERIE, SR_SONNERIE).decodeAudioData(octets);
  } catch (err) {
    if (!annule && $('#fab-zone')) $('#fab-zone').innerHTML = `<p style="color:var(--rouge)">Impossible de préparer cette chanson : ${esc(err?.message || String(err))}</p><p class="doux petit">Vérifiez votre connexion et réessayez.</p>`;
    return;
  }
  if (annule || !$('#fab-zone')) return;
  const duree = source.duration;
  let longueur = Math.min(45, Math.floor(duree)), debut = 0;
  const maxDebut = () => Math.max(0, Math.floor(duree - longueur));
  $('#fab-zone').innerHTML = `
    <div class="boutons" style="margin:8px 0" id="fab-longueurs">${[30, 45].filter((l) => l <= duree + 0.5).map((l) => `<button class="btn petit ${l === longueur ? '' : 'secondaire'}" data-long="${l}">${l} secondes</button>`).join('') || `<span class="doux petit">Chanson courte : ${Math.round(duree)} s</span>`}</div>
    <label class="petit" style="display:block">Passage : de <b id="fab-de">0:00</b> à <b id="fab-a">${fmt(longueur)}</b> <span class="doux">(chanson de ${fmt(duree)})</span>
      <input type="range" id="fab-debut" min="0" max="${maxDebut()}" step="1" value="0" style="width:100%"></label>
    <div class="boutons rapides-debut">${[0, 15, 30, 45, 60].filter((x) => x <= maxDebut()).map((x) => `<button class="btn secondaire petit" data-deb="${x}">${fmt(x)}</button>`).join('')}</div>
    <p class="doux petit" style="margin:8px 0">🔔 La signature sonore de MongongoWay (1,6 s) est jouée au début : on reconnaît tout de suite la sonnerie MongongoWay.</p>
    <audio id="fab-lecteur" controls style="width:100%;margin:6px 0" class="cache"></audio>
    <button class="btn secondaire plein" id="fab-ecouter">▶ Écouter le morceau</button>
    <button class="btn plein" id="fab-valider" style="margin-top:8px">✅ Valider et enregistrer dans le téléphone</button>
    <div id="fab-fini"></div>`;
  lecteur = $('#fab-lecteur');
  const majPassage = () => {
    const r = $('#fab-debut'); r.max = maxDebut(); debut = Math.min(debut, maxDebut()); r.value = debut;
    $('#fab-de').textContent = fmt(debut); $('#fab-a').textContent = fmt(Math.min(duree, debut + longueur));
    nettoyer(); lecteur.classList.add('cache'); $('#fab-ecouter').textContent = '▶ Écouter le morceau';
  };
  $('#fab-debut').oninput = (e) => { debut = Number(e.target.value); majPassage(); };
  document.querySelectorAll('[data-deb]').forEach((b) => { b.onclick = () => { debut = Number(b.dataset.deb); majPassage(); }; });
  $('#fab-longueurs').onclick = (e) => {
    const b = e.target.closest('[data-long]'); if (!b) return;
    longueur = Number(b.dataset.long);
    document.querySelectorAll('[data-long]').forEach((x) => x.classList.toggle('secondaire', x !== b));
    majPassage();
  };
  const fabriquer = async (bouton, texte) => {
    bouton.disabled = true; const avant = bouton.textContent; bouton.textContent = texte;
    try { return await rendreSonnerie(source, debut, Math.min(longueur, duree - debut)); }
    finally { bouton.disabled = false; bouton.textContent = avant; }
  };
  $('#fab-ecouter').onclick = async (e) => {
    const b = e.currentTarget;
    if (urlEssai && !lecteur.paused) { lecteur.pause(); b.textContent = '▶ Écouter le morceau'; return; }
    if (!urlEssai) urlEssai = URL.createObjectURL(await fabriquer(b, '⏳ Préparation…'));
    lecteur.src = urlEssai; lecteur.classList.remove('cache');
    lecteur.onended = () => { b.textContent = '▶ Écouter le morceau'; };
    lecteur.play().catch(() => {}); b.textContent = '⏸ Pause';
  };
  $('#fab-valider').onclick = async (e) => {
    const blob = await fabriquer(e.currentTarget, '⏳ Fabrication de la sonnerie…');
    const nom = `MongongoWay - ${t.titre}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) + '.wav';
    const fichier = new File([blob], nom, { type: 'audio/wav' });
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(fichier); lien.download = nom;
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
    const partage = navigator.canShare?.({ files: [fichier] });
    $('#fab-fini').innerHTML = `<div class="carte" style="margin-top:12px;padding:12px">
      <b>✅ « ${esc(nom)} » est enregistré</b> <span class="doux petit">(${(blob.size / 1048576).toFixed(1).replace('.', ',')} Mo, dans « Téléchargements »)</span>
      <p class="petit" style="margin:8px 0 4px"><b>Pour en faire la sonnerie du téléphone :</b></p>
      <ol class="petit" style="margin:0;padding-left:20px"><li>Ouvrez <b>Paramètres</b> → <b>Son</b> (ou Sons et vibrations) → <b>Sonnerie</b>.</li>
      <li>Touchez <b>＋</b> ou « Ajouter » / « Depuis le stockage ».</li><li>Choisissez <b>${esc(nom)}</b> dans Téléchargements.</li></ol>
      ${partage ? '<button class="btn secondaire petit" id="fab-partager" style="margin-top:10px">📤 Le fichier n\'apparaît pas ? L\'enregistrer autrement</button>' : ''}</div>`;
    $('#fab-partager')?.addEventListener('click', () => navigator.share({ files: [fichier], title: nom }).catch(() => {}));
    toast('📥 Sonnerie enregistrée dans le téléphone.');
  };
}

// =========================================================
// 🔔 MA SONNERIE D'APPEL : une chanson de MongongoWay, lue en ligne (rien n'est enregistré dans le téléphone)
// =========================================================
async function vueSonnerie() {
  chargement();
  const tous = (await chargerCatalogue()).filter((t) => t.audio_path || t.video_path);
  const libres = tous.filter((t) => titreLibre(t));
  let choix = lireSonnerie(), essai = null, arretEssai = null;
  const fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  const couperEssai = () => { arretEssai?.(); arretEssai = null; essai = null; document.querySelectorAll('[data-essai]').forEach((b) => { b.textContent = '▶'; }); };
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="#/profil">← Profil</a></p>
    <h1 style="margin:0 0 6px">🔔 Ma sonnerie d'appel</h1>
    <p class="doux petit" style="margin-top:0">Quand un croyant vous appelle dans MongongoWay, c'est cette chanson qui sonne. Elle est lue directement en ligne : <b>rien n'est enregistré dans la mémoire du téléphone</b>.</p>
    <div class="carte sonnerie-actuelle" id="sonnerie-actuelle"></div>
    <p class="doux petit">ℹ️ La chanson sonne quand MongongoWay est ouvert. Application fermée, la notification d'appel garde le son du téléphone. Sans connexion suffisante, la sonnerie habituelle prend le relais.</p>
    <p class="petit" style="margin:12px 0 4px"><b>📥 Ou enregistrez un morceau dans le téléphone</b> : touchez 📥 à côté d'une chanson, choisissez un passage de 30 ou 45 secondes, écoutez-le, puis validez. Il sera prêt à servir de sonnerie du téléphone, avec la signature sonore de MongongoWay au début.</p>
    <input id="cherche-sonnerie" placeholder="🔍 Chercher une chanson ou un artiste" autocomplete="off" style="margin:8px 0">
    ${libres.length < tous.length ? `<p class="doux petit" style="margin:0 0 6px">🔒 Les chansons des autres artistes sont réservées aux abonnés Premium.</p>` : ''}
    <div id="liste-sonnerie" class="liste-sonnerie"></div>`;
  const dessinerActuelle = () => {
    const z = $('#sonnerie-actuelle');
    if (!choix?.id) { z.innerHTML = '<b>Sonnerie actuelle :</b> sonnerie par défaut de MongongoWay 🎶'; return; }
    const d = Number(choix.duree) || 0;
    z.innerHTML = `<b>Sonnerie actuelle :</b> 🎵 ${esc(choix.titre)} <span class="doux">· ${esc(choix.artiste || '')}</span>
      ${d > 10 ? `<label class="petit" style="display:block;margin-top:10px">Commencer à <b id="debut-txt">${fmt(choix.debut || 0)}</b> <span class="doux">(le refrain, par exemple)</span>
        <input type="range" id="debut-son" min="0" max="${Math.max(0, Math.floor(d - 10))}" step="1" value="${Math.floor(choix.debut || 0)}" style="width:100%"></label>` : ''}
      <div class="boutons" style="margin-top:10px"><button class="btn petit" id="essayer-sonnerie">▶ Écouter la sonnerie</button><button class="btn secondaire petit" id="defaut-sonnerie">Sonnerie par défaut</button></div>`;
    $('#debut-son')?.addEventListener('input', (e) => { $('#debut-txt').textContent = fmt(Number(e.target.value)); });
    $('#debut-son')?.addEventListener('change', (e) => { choix.debut = Number(e.target.value); localStorage.setItem(CLE_SONNERIE, JSON.stringify(choix)); toast(`Départ réglé à ${fmt(choix.debut)}.`); });
    $('#essayer-sonnerie').onclick = (e) => {
      const b = e.currentTarget;
      if (essai === 'actuelle') { couperEssai(); b.textContent = '▶ Écouter la sonnerie'; return; }
      couperEssai(); essai = 'actuelle'; b.textContent = '⏹ Arrêter';
      arretEssai = sonnerieChanson(choix, { vibrer: false });
      setTimeout(() => { if (essai === 'actuelle') { couperEssai(); if ($('#essayer-sonnerie')) $('#essayer-sonnerie').textContent = '▶ Écouter la sonnerie'; } }, 15000);
    };
    $('#defaut-sonnerie').onclick = () => { couperEssai(); localStorage.removeItem(CLE_SONNERIE); choix = null; dessinerActuelle(); dessinerListe(); toast('Sonnerie par défaut rétablie.'); };
  };
  const dessinerListe = () => {
    const q = ($('#cherche-sonnerie')?.value || '').trim().toLowerCase();
    const liste = tous.filter((t) => !q || `${t.titre} ${t.artistes?.nom_scene || ''}`.toLowerCase().includes(q))
      .sort((a, b) => titreLibre(b) - titreLibre(a) || a.titre.localeCompare(b.titre, 'fr')).slice(0, 120);
    $('#liste-sonnerie').innerHTML = liste.map((t) => {
      const ok = titreLibre(t), actif = choix?.id === t.id;
      return `<div class="ligne-sonnerie ${ok ? '' : 'verrou'} ${actif ? 'actif' : ''}">
        ${ok ? `<button class="btn-choix" data-essai="${t.id}" aria-label="Écouter">▶</button>` : '<span class="btn-choix">🔒</span>'}
        <div class="lt-infos"><div class="lt-titre">${esc(t.titre)}</div><div class="lt-artiste">${esc(t.artistes?.nom_scene || '')}${t.duree_sec ? ' · ' + fmt(t.duree_sec) : ''}</div></div>
        ${actif ? '<span class="pl-etat">✓ Ma sonnerie</span>' : ok ? `<button class="btn petit" data-choisir="${t.id}">Choisir</button>` : ''}
        ${ok ? `<button class="btn-choix" data-fabriquer="${t.id}" aria-label="Enregistrer comme sonnerie dans le téléphone" title="Enregistrer dans le téléphone">📥</button>` : ''}</div>`;
    }).join('') || '<p class="doux">Aucune chanson trouvée.</p>';
  };
  $('#cherche-sonnerie').oninput = dessinerListe;
  $('#liste-sonnerie').onclick = (e) => {
    const es = e.target.closest('[data-essai]'), ch = e.target.closest('[data-choisir]'), fb = e.target.closest('[data-fabriquer]');
    if (fb) { couperEssai(); return fabriquerSonnerie(tous.find((x) => x.id === fb.dataset.fabriquer)); }
    if (es) {
      const t = tous.find((x) => x.id === es.dataset.essai);
      if (essai === t.id) return couperEssai();
      couperEssai(); essai = t.id; es.textContent = '⏹';
      arretEssai = sonnerieChanson({ id: t.id, audio_path: t.audio_path, video_path: t.video_path, debut: 0 }, { vibrer: false });
      setTimeout(() => { if (essai === t.id) couperEssai(); }, 15000);
    }
    if (ch) {
      const t = tous.find((x) => x.id === ch.dataset.choisir);
      couperEssai();
      choix = { id: t.id, titre: t.titre, artiste: t.artistes?.nom_scene || '', audio_path: t.audio_path || null, video_path: t.video_path || null, duree: t.duree_sec || 0, debut: 0 };
      localStorage.setItem(CLE_SONNERIE, JSON.stringify(choix));
      toast(`🔔 « ${t.titre} » est votre sonnerie d'appel.`);
      dessinerActuelle(); dessinerListe();
      $('#sonnerie-actuelle').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  dessinerActuelle(); dessinerListe();
  const quitter = () => { couperEssai(); window.removeEventListener('hashchange', quitter); };
  window.addEventListener('hashchange', quitter);
}

// =========================================================
// 🏠 COMMUNIONS DE MAISONNÉE : Section → Secteur → Rameau → Communion, carte et « près de moi »
// =========================================================
const JOURS_SEM = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const LANGUES_COMM = ['lingala', 'français', 'lingala et français', 'kikongo', 'swahili', 'tshiluba', 'autre'];
const COULEURS_SECTION = ['#e8b840', '#6a5acd', '#2e9e5b', '#d0393e', '#1e88c7', '#d9822b', '#b04fb0', '#4aa3a3'];
const KINSHASA = [-4.3317, 15.3139];
// Itinéraire vers la zone d'une communion (sans l'adresse précise) : on arrive dans le quartier, à quelques centaines de mètres
const lienItineraireZone = (c) => c?.lat_zone != null ? `https://www.google.com/maps/dir/?api=1&destination=${c.lat_zone.toFixed(5)},${c.lng_zone.toFixed(5)}` : null;

const comm = { position: null, carte: null };
const quandComm = (c) => [c.jour != null ? JOURS_SEM[c.jour] : null, c.heure ? `${Number(c.heure.slice(0, 2))} h ${c.heure.slice(3, 5)}` : null].filter(Boolean).join(' à ') || 'Jour à préciser';
function distanceKm(a, b) {
  const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dg = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const fmtKm = (d) => d < 1 ? Math.round(d * 1000 / 50) * 50 + ' m' : d.toFixed(1).replace('.', ',') + ' km';
let leafletPret = null;
function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPret) return leafletPret;
  leafletPret = new Promise((ok, ko) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
    js.onload = () => ok(window.L); js.onerror = () => { leafletPret = null; ko(new Error('Carte indisponible (connexion ?)')); };
    document.head.appendChild(js);
  });
  return leafletPret;
}
function fondCarte(L, carte, satellite = false) {
  const plan = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Images © Esri' });
  (satellite ? sat : plan).addTo(carte);
  L.control.layers({ '🗺 Plan': plan, '🛰 Satellite': sat }, null, { position: 'topright' }).addTo(carte);
}
// Position précise : le premier relevé vient souvent du réseau (centaines de mètres d'erreur) ;
// on écoute le GPS jusqu'à 20 s et on garde la mesure la plus précise (arrêt dès ± 20 m).
function maPositionPrecise(suivi) {
  return new Promise((ok, ko) => {
    if (!navigator.geolocation) return ko(new Error('Localisation indisponible sur cet appareil.'));
    let meilleure = null, fini = false;
    const finir = () => { if (fini) return; fini = true; navigator.geolocation.clearWatch(id); clearTimeout(t);
      meilleure ? ok(meilleure) : ko(new Error('Position introuvable. Activez la localisation (GPS) en mode précis, ou touchez la carte à l\'endroit exact.')); };
    const id = navigator.geolocation.watchPosition((p) => {
      const m = { pt: [p.coords.latitude, p.coords.longitude], precision: Math.round(p.coords.accuracy || 9999) };
      if (!meilleure || m.precision < meilleure.precision) { meilleure = m; suivi?.(m); }
      if (m.precision <= 20) finir();
    }, (e) => { if (e.code === 1) { fini = true; navigator.geolocation.clearWatch(id); clearTimeout(t); ko(new Error('Autorisez la localisation pour MongongoWay dans les réglages du téléphone.')); } },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    const t = setTimeout(finir, 20000);
  });
}
function maPosition() {
  return new Promise((ok, ko) => {
    if (!navigator.geolocation) return ko(new Error('Localisation indisponible sur cet appareil.'));
    navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]),
      (e) => ko(new Error(e.code === 1 ? 'Autorisez la localisation pour MongongoWay dans les réglages du téléphone.' : 'Position introuvable pour le moment. Réessayez dehors ou près d\'une fenêtre.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
async function chargerHierarchie() {
  const [{ data: sections }, { data: secteurs }, { data: rameaux }] = await Promise.all([
    sb.from('sections').select('id, nom').order('nom'), sb.from('secteurs').select('id, nom, section_id').order('nom'), sb.from('rameaux').select('id, nom, secteur_id').order('nom')]);
  return { sections: sections || [], secteurs: secteurs || [], rameaux: rameaux || [] };
}
function cheminComm(h, rameauId) {
  const r = h.rameaux.find((x) => x.id === rameauId), se = r && h.secteurs.find((x) => x.id === r.secteur_id), sc = se && h.sections.find((x) => x.id === se.section_id);
  return { rameau: r, secteur: se, section: sc };
}
// ===== 📢 Annonces des sections, secteurs, rameaux et communions =====
// Chacun ne voit que les annonces de sa communion et des niveaux au-dessus (rameau, secteur, section).
const NIVEAUX_COMM = { communion: ['🏡', 'Communion'], rameau: ['🌿', 'Rameau'], secteur: ['🧭', 'Secteur'], section: ['🗺', 'Section'] };
function nomNiveau(h, comms, niveau, id) {
  const l = niveau === 'communion' ? comms.find((x) => x.id === id) : (h[niveau === 'rameau' ? 'rameaux' : niveau + 's'] || []).find((x) => x.id === id);
  return l?.nom || '—';
}
// Où ce membre peut-il publier ? (coordonnateur, responsable nommé, administration)
async function mesTribunes(h, comms) {
  const uid = etat.session.user.id, gestion = estAdmin() || estModerateur();
  if (gestion) return [
    ...h.sections.map((x) => ['section', x.id]), ...h.secteurs.map((x) => ['secteur', x.id]),
    ...h.rameaux.map((x) => ['rameau', x.id]), ...comms.filter((c) => c.statut === 'validee').map((c) => ['communion', c.id])];
  const { data: resp } = await sb.from('responsables_niveaux').select('niveau, cible_id').eq('profil_id', uid);
  const t = [];
  // coordonnateur : sa communion, son rameau, son secteur et sa section
  comms.filter((c) => c.hote_id === uid && c.statut === 'validee').forEach((c) => {
    const ch = cheminComm(h, c.rameau_id);
    t.push(['communion', c.id]);
    if (ch.rameau) t.push(['rameau', ch.rameau.id]);
    if (ch.secteur) t.push(['secteur', ch.secteur.id]);
    if (ch.section) t.push(['section', ch.section.id]);
  });
  (resp || []).forEach((r) => t.push([r.niveau, r.cible_id]));
  const vus = new Set();
  return t.filter(([n, id]) => !vus.has(n + id) && vus.add(n + id)).sort((a, b) => ['section', 'secteur', 'rameau', 'communion'].indexOf(a[0]) - ['section', 'secteur', 'rameau', 'communion'].indexOf(b[0]));
}
async function vueAnnoncesComm(cible = null, filtreNiveau = '') {
  chargement();
  const uid = etat.session.user.id, gestion = estAdmin() || estModerateur();
  const [h, { data: comms }, { data, error }] = await Promise.all([
    chargerHierarchie(), sb.from('communions').select('id, nom, hote_id, statut, rameau_id'),
    sb.from('communications').select('*, profils!auteur_id(nom_complet, photo_path)').order('cree_le', { ascending: false }).limit(150)]);
  if (error) throw error;
  const tribunes = await mesTribunes(h, comms || []);
  const auj = jourKinshasa();
  const toutes = (data || []).filter((a) => !filtreNiveau || a.niveau === filtreNiveau);
  const liste = toutes.filter((a) => a.date_debut <= auj && a.date_fin >= auj);
  const programmees = toutes.filter((a) => a.date_debut > auj), archivees = toutes.filter((a) => a.date_fin < auj);
  const periode = (a) => `<span class="ann-periode">📅 du ${dateCourteJ(a.date_debut)} au ${dateCourteJ(a.date_fin)}</span>`;
  const carte = (a, etatA = '') => `
      <article class="carte ann-comm ${a.id === cible ? 'cible' : ''} ${etatA}" id="ann-${a.id}">
        <div class="ann-tete"><span class="ann-niveau n-${a.niveau}">${NIVEAUX_COMM[a.niveau][0]} ${NIVEAUX_COMM[a.niveau][1]} ${esc(nomNiveau(h, comms || [], a.niveau, a.cible_id))}</span>
          ${a.auteur_id === uid || gestion ? `<span>${etatA === 'archivee' ? '' : `<button class="lien-bouton petit" data-modif-ann="${a.id}">✏️</button> `}<button class="lien-bouton petit" data-suppr-ann="${a.id}">🗑</button></span>` : ''}</div>
        <h3 style="margin:6px 0 4px">${esc(a.titre)}</h3>
        ${a.audience === 'coordonnateurs' ? '<span class="ann-coordo">🧑‍💼 Coordonnateurs seulement</span> ' : ''}${periode(a)}
        <div class="ann-texte">${texteRiche(a.contenu)}</div>
        <div class="ann-pied">${avatar(a.profils?.nom_complet, a.profils?.photo_path, 'avatar petit-avatar', a.auteur_id)}<span>${esc(a.profils?.nom_complet || 'Membre')} · ${momentPrecis(a.cree_le)}${a.modifie_le ? ' · modifiée' : ''}</span></div>
        ${etatA === 'archivee' && (a.auteur_id === uid || gestion) ? `<button class="btn petit" style="margin-top:8px" data-republier="${a.id}">🔁 Republier avec une nouvelle période</button>` : ''}
      </article>`;
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="#/communions">← Communions</a></p>
    <h1 style="margin-bottom:4px">📢 Annonces</h1>
    <p class="doux petit" style="margin-top:0">Les communications de votre <b>communion</b>, de votre <b>rameau</b>, de votre <b>secteur</b> et de votre <b>section</b>.${gestion ? ' Vous voyez toutes les annonces (administration).' : ''}</p>
    ${tribunes.length ? '<button class="btn plein" id="ann-publier">✍ Publier une annonce</button>' : ''}
    <div class="boutons" style="margin:10px 0">${[['', 'Toutes'], ...Object.entries(NIVEAUX_COMM).map(([k, [i, t]]) => [k, i + ' ' + t])].map(([k, t]) => `<button class="btn petit ${filtreNiveau === k ? '' : 'secondaire'}" data-niv="${k}">${t}</button>`).join('')}</div>
    ${liste.length ? liste.map((a) => carte(a)).join('') : `<div class="vide">Aucune annonce en cours.${tribunes.length ? '' : ' Inscrivez-vous dans une communion pour recevoir ses annonces et celles de son rameau, de son secteur et de sa section.'}</div>`}
    ${programmees.length ? `<h3>⏳ Programmées <span class="doux petit">(${programmees.length}) — publiées et notifiées le premier jour de leur période</span></h3>${programmees.map((a) => carte(a, 'programmee')).join('')}` : ''}
    ${archivees.length ? `<details class="ann-archives" ${archivees.some((a) => a.id === cible) ? 'open' : ''}><summary>🗄 Archivées (${archivees.length}) — visibles seulement par ${gestion ? 'leur auteur et l\'administration' : 'vous'}</summary>${archivees.map((a) => carte(a, 'archivee')).join('')}</details>` : ''}`;
  if (cible) setTimeout(() => $('#ann-' + cible)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200);
  $$('[data-niv]').forEach((b) => b.onclick = () => vueAnnoncesComm(null, b.dataset.niv));
  $('#ann-publier')?.addEventListener('click', () => formulaireAnnonceComm(h, comms || [], tribunes));
  $$('[data-suppr-ann]').forEach((b) => b.onclick = async () => {
    if (!confirm('Supprimer définitivement cette annonce ?')) return;
    const { error: er } = await sb.from('communications').delete().eq('id', b.dataset.supprAnn);
    if (er) return erreur(er); toast('Annonce supprimée.'); vueAnnoncesComm(null, filtreNiveau);
  });
  $$('[data-modif-ann]').forEach((b) => b.onclick = () => formulaireAnnonceComm(h, comms || [], tribunes, (data || []).find((x) => x.id === b.dataset.modifAnn)));
  $$('[data-republier]').forEach((b) => b.onclick = () => formulaireAnnonceComm(h, comms || [], tribunes, (data || []).find((x) => x.id === b.dataset.republier), true));
}
const dateCourteJ = (j) => j ? `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}` : '';
function formulaireAnnonceComm(h, comms, tribunes, a = null, republier = false) {
  const auj = jourKinshasa();
  const d1 = republier || !a ? auj : a.date_debut, d2 = republier || !a ? decalerJour(auj, 7) : a.date_fin;
  const opts = tribunes.map(([n, id]) => `<option value="${n}|${id}" ${a && a.niveau === n && a.cible_id === id ? 'selected' : ''}>${NIVEAUX_COMM[n][0]} ${NIVEAUX_COMM[n][1]} ${esc(nomNiveau(h, comms, n, id))}</option>`).join('');
  ouvrirModale(`<h2 style="margin-top:0">${republier ? '🔁 Republier l\'annonce' : a ? '✏️ Modifier l\'annonce' : '✍ Nouvelle annonce'}</h2>
    <form id="f-ann">
      ${a ? '' : `<label for="ann-pour">Où ?</label><select id="ann-pour" required>${opts}</select>
      <p class="doux petit" style="margin:4px 0 0">Une annonce de rameau est vue par toutes les communions de ce rameau ; de secteur, par tous ses rameaux ; de section, par tous ses secteurs.</p>`}
      <div id="ann-public-zone"><label>Pour qui ?</label>
        <div class="ann-public">
          <label><input type="radio" name="ann-public" value="tous" ${a?.audience === 'coordonnateurs' ? '' : 'checked'}> 👥 Tous les croyants</label>
          <label><input type="radio" name="ann-public" value="coordonnateurs" ${a?.audience === 'coordonnateurs' ? 'checked' : ''}> 🧑‍💼 Coordonnateurs seulement</label>
        </div>
        <p class="doux petit" style="margin:4px 0 0">« Coordonnateurs seulement » : seuls les coordonnateurs des communions concernées (et les responsables) la voient, pas les autres croyants.</p></div>
      <label for="ann-titre">Titre</label><input id="ann-titre" required minlength="2" maxlength="120" value="${esc(a?.titre || '')}" placeholder="Ex. : Veillée de prière samedi">
      <label for="ann-texte">Message</label><textarea id="ann-texte" rows="6" required maxlength="3000" placeholder="Date, heure, lieu, ce qu'il faut apporter…">${esc(a?.contenu || '')}</textarea>
      <label>Période de l'annonce</label>
      <div class="ann-dates"><label class="petit">Du<input type="date" id="ann-d1" required min="${a && !republier ? '' : auj}" value="${d1}"></label><label class="petit">Au<input type="date" id="ann-d2" required min="${auj}" value="${d2}"></label></div>
      <p class="doux petit" style="margin:4px 0 0">Les croyants concernés sont prévenus le premier jour, puis reçoivent un rappel la veille de la fin. Après la fin, l'annonce est archivée : vous seul la voyez et pouvez la republier.</p>
      <button class="btn plein" type="submit" style="margin-top:12px">${republier ? '🔁 Republier et prévenir les croyants' : a ? 'Enregistrer' : '📢 Publier'}</button>
    </form>`);
  // une annonce de communion s'adresse à toute la communion (le choix « coordonnateurs » n'a de sens qu'au-dessus)
  const majPublic = () => { const niv = a ? a.niveau : ($('#ann-pour')?.value || '').split('|')[0]; $('#ann-public-zone').hidden = niv === 'communion'; };
  $('#ann-pour')?.addEventListener('change', majPublic); majPublic();
  $('#f-ann').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter || $('#f-ann button'); b.disabled = true;
    const titre = $('#ann-titre').value.trim(), contenu = $('#ann-texte').value.trim();
    const date_debut = $('#ann-d1').value, date_fin = $('#ann-d2').value;
    const niv = a ? a.niveau : $('#ann-pour').value.split('|')[0];
    const audience = niv === 'communion' ? 'tous' : ($('input[name="ann-public"]:checked')?.value || 'tous');
    if (!date_debut || !date_fin || date_fin < date_debut) { b.disabled = false; return toast('La date de fin doit être après la date de début.', true); }
    if (date_fin < auj) { b.disabled = false; return toast('La période doit finir aujourd\'hui ou plus tard.', true); }
    let error;
    if (a) ({ error } = await sb.from('communications').update({ titre, contenu, date_debut, date_fin, audience, modifie_le: new Date().toISOString() }).eq('id', a.id));
    else {
      const [niveau, cible_id] = $('#ann-pour').value.split('|');
      ({ error } = await sb.from('communications').insert({ niveau, cible_id, auteur_id: etat.session.user.id, titre, contenu, date_debut, date_fin, audience }));
    }
    if (error) { b.disabled = false; return erreur(error); }
    const futur = date_debut > auj;
    fermerModale();
    toast(futur ? `⏳ Annonce programmée : elle paraîtra le ${dateCourteJ(date_debut)} et les croyants seront prévenus ce jour-là.`
      : republier ? '🔁 Annonce republiée : les croyants concernés sont prévenus.' : a ? '✓ Annonce modifiée.' : '📢 Annonce publiée : les croyants concernés sont prévenus.');
    vueAnnoncesComm();
  };
}
// Administration : responsables des sections, secteurs et rameaux (ils peuvent publier des annonces)
async function vueResponsablesComm() {
  if (!(estAdmin() || estModerateur())) { location.hash = '#/communions'; return; }
  chargement();
  const [h, { data, error }] = await Promise.all([chargerHierarchie(),
    sb.from('responsables_niveaux').select('*, profils!profil_id(nom_complet, photo_path)').order('cree_le')]);
  if (error) throw error;
  const resp = data || [];
  const bloc = (niveau, liste, cle) => liste.map((x) => {
    const r = resp.filter((y) => y.niveau === niveau && y.cible_id === x.id);
    return `<div class="resp-ligne"><div><b>${NIVEAUX_COMM[niveau][0]} ${esc(x.nom)}</b>${cle ? ` <span class="doux petit">${esc(cle(x))}</span>` : ''}</div>
      <div class="resp-noms">${r.map((y) => `<span class="act-puce">${esc(y.profils?.nom_complet || 'Membre')} <button class="lien-bouton" data-retirer-resp="${y.id}" title="Retirer">✕</button></span>`).join('')}
      <button class="btn petit secondaire" data-nommer="${niveau}|${x.id}">＋ Nommer</button></div></div>`;
  }).join('');
  const sec = (id) => h.sections.find((x) => x.id === id)?.nom || '', sect = (id) => h.secteurs.find((x) => x.id === id);
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="#/communions">← Communions</a></p>
    <h1 style="margin-bottom:4px">👥 Responsables</h1>
    <p class="doux petit" style="margin-top:0">Les responsables nommés ici peuvent publier des annonces pour leur section, leur secteur ou leur rameau. Les coordonnateurs publient déjà pour leur communion.</p>
    <h3>🗺 Sections</h3>${bloc('section', h.sections) || '<p class="doux">Aucune section.</p>'}
    <h3>🧭 Secteurs</h3>${bloc('secteur', h.secteurs, (x) => sec(x.section_id)) || '<p class="doux">Aucun secteur.</p>'}
    <h3>🌿 Rameaux</h3>${bloc('rameau', h.rameaux, (x) => { const s2 = sect(x.secteur_id); return s2 ? s2.nom + ' · ' + sec(s2.section_id) : ''; }) || '<p class="doux">Aucun rameau.</p>'}`;
  $$('[data-retirer-resp]').forEach((b) => b.onclick = async () => {
    if (!confirm('Retirer ce responsable ?')) return;
    const { error: er } = await sb.from('responsables_niveaux').delete().eq('id', b.dataset.retirerResp);
    if (er) return erreur(er); vueResponsablesComm();
  });
  $$('[data-nommer]').forEach((b) => b.onclick = () => {
    const [niveau, cible] = b.dataset.nommer.split('|');
    ouvrirModale(`<h2 style="margin-top:0">＋ Nommer un responsable</h2><label for="resp-q">Nom du croyant</label><input id="resp-q" placeholder="Tapez au moins 2 lettres" autocomplete="off"><div id="resp-res" class="liste-nominative"></div>`);
    let t = null;
    $('#resp-q').oninput = (e) => { clearTimeout(t); t = setTimeout(async () => {
      const q = e.target.value.trim(); if (q.length < 2) { $('#resp-res').innerHTML = ''; return; }
      const { data: p } = await sb.from('profils').select('id, nom_complet, photo_path').ilike('nom_complet', `%${q.replace(/[%_]/g, '')}%`).limit(8);
      $('#resp-res').innerHTML = (p || []).map((x) => `<button class="ligne-nom" data-choisir="${x.id}">${avatar(x.nom_complet, x.photo_path)}<span>${esc(x.nom_complet)}</span></button>`).join('') || '<p class="doux petit">Aucun croyant trouvé.</p>';
      $$('[data-choisir]').forEach((c) => c.onclick = async () => {
        const { error: er } = await sb.from('responsables_niveaux').insert({ niveau, cible_id: cible, profil_id: c.dataset.choisir, nomme_par: etat.session.user.id });
        if (er) return er.code === '23505' ? toast('Déjà responsable.') : erreur(er);
        fermerModale(); toast('✓ Responsable nommé.'); vueResponsablesComm();
      });
    }, 300); };
  });
}

async function vueCommunions(sous) {
  if (sous === 'annonces' || sous?.startsWith('annonces/')) return vueAnnoncesComm(sous.split('/')[1] || null);
  if (sous === 'responsables') return vueResponsablesComm();
  if (sous === 'nouvelle') return formulaireCommunion();
  if (sous && sous.startsWith('modifier-')) return formulaireCommunion(sous.slice(9));
  if (sous) return vueUneCommunion(sous);
  chargement();
  const uid = etat.session.user.id, gestion = estAdmin() || estModerateur();
  const [h, { data: liste, error }, { data: comptes }, { data: mesInscr }, { data: demandesGestion }] = await Promise.all([
    chargerHierarchie(),
    sb.from('communions').select('*, profils!hote_id(nom_complet, photo_path)').order('nom'),
    sb.rpc('compte_communions'),
    sb.from('communion_membres').select('communion_id, statut').eq('profil_id', uid),
    gestion ? sb.from('demandes_coordination').select('id, communion_id, profils!profil_id(nom_complet)').eq('statut', 'en_attente') : Promise.resolve({ data: [] })]);
  if (error) throw error;
  const telsCoord = new Map((((await sb.rpc('telephones_coordonnateurs')).data) || []).map((x) => [x.communion_id, (x.telephone || '').replace(/[^\d+]/g, '')]));
  // Points exacts que ce membre a le droit de voir (coordonnateur, inscrit, administration) : distance juste
  const exacts = new Map((((await sb.from('communions_lieux').select('communion_id, lat, lng')).data) || []).map((x) => [x.communion_id, [x.lat, x.lng]]));
  const contactsComm = (c, petit = true) => {
    const t = telsCoord.get(c.id), cl = petit ? 'btn petit' : 'btn';
    const ecrire = contactDirectPermis(c.hote_id) ? `#/messages/${c.hote_id}/communion/${c.id}` : `#/membre/${c.hote_id}`;
    return `${t ? `<a class="${cl}" href="tel:${esc(t)}">📞 Appeler</a><a class="${cl} secondaire" href="https://wa.me/${t.replace(/\D/g, '')}" target="_blank" rel="noopener">💬 WhatsApp</a>` : ''}<a class="${cl} secondaire" href="${ecrire}">✉️ Écrire</a>`;
  };
  const nb = new Map((comptes || []).map((x) => [x.communion_id, x.inscrits]));
  const miennes = new Set((mesInscr || []).filter((x) => x.statut === 'approuve').map((x) => x.communion_id));
  const enAttenteMoi = new Set((mesInscr || []).filter((x) => x.statut === 'en_attente').map((x) => x.communion_id));
  const toutes = (liste || []).map((c) => ({ ...c, ...cheminComm(h, c.rameau_id), inscrits: nb.get(c.id) || 0, inscrit: miennes.has(c.id) }));
  const validees = toutes.filter((c) => c.statut === 'validee');
  const enAttente = toutes.filter((c) => c.statut === 'en_attente' && gestion);
  const moiHote = toutes.filter((c) => c.hote_id === uid);
  const couleurSection = (id) => COULEURS_SECTION[Math.max(0, h.sections.findIndex((x) => x.id === id)) % COULEURS_SECTION.length];
  const filtre = { section: '', secteur: '', rameau: '', jour: '' };
  vue.innerHTML = `
    <h1 style="margin-bottom:4px">🏠 Communions de maisonnée</h1>
    <p class="doux petit" style="margin-top:0">Trouvez une communion près de chez vous et rejoignez-la. Sur la carte, chaque cercle montre une <b>zone approximative</b> : l'adresse exacte est donnée aux inscrits.</p>
    <div class="boutons" style="margin-bottom:10px">
      <button class="btn petit" id="pres-de-moi">📍 Près de moi</button>
      <a class="btn secondaire petit" href="#/communions/annonces">📢 Annonces</a>
      ${gestion ? '<a class="btn secondaire petit" href="#/communions/responsables">👥 Responsables</a>' : ''}
      ${moiHote.length ? `<a class="btn secondaire petit" href="#/communions/${moiHote[0].id}">🏡 Ma communion${moiHote[0].statut !== 'validee' ? ' (en attente)' : ''}</a>` : '<a class="btn secondaire petit" href="#/communions/nouvelle">＋ Je suis coordonnateur : créer ma communion</a>'}
    </div>
    ${(demandesGestion || []).length ? `<div class="carte comm-attente"><b>🙋 Demandes de coordination (${demandesGestion.length})</b>${demandesGestion.map((d) => `<a class="comm-ligne" href="#/communions/${d.communion_id}"><span><b>${esc(d.profils?.nom_complet || 'Membre')}</b> <span class="doux petit">· ${esc(toutes.find((c) => c.id === d.communion_id)?.nom || '')}</span></span><span>›</span></a>`).join('')}</div>` : ''}
    ${enAttente.length ? `<div class="carte comm-attente"><b>🛡 À valider (${enAttente.length})</b>${enAttente.map((c) => `<a class="comm-ligne" href="#/communions/${c.id}"><span>⏳ <b>${esc(c.nom)}</b> <span class="doux petit">· ${esc(c.profils?.nom_complet || '')} · ${esc([c.section?.nom, c.secteur?.nom, c.rameau?.nom].filter(Boolean).join(' › '))}</span></span><span>›</span></a>`).join('')}</div>` : ''}
    <div class="comm-filtres">
      <select id="f-section"><option value="">Toutes les sections</option>${h.sections.map((x) => `<option value="${x.id}">${esc(x.nom)}</option>`).join('')}</select>
      <select id="f-secteur"><option value="">Tous les secteurs</option></select>
      <select id="f-rameau"><option value="">Tous les rameaux</option></select>
      <select id="f-jour"><option value="">Tous les jours</option>${JOURS_SEM.map((j, i) => `<option value="${i}">${j}</option>`).join('')}</select>
    </div>
    <div id="plus-proche"></div>
    <div id="carte-comm" class="carte-comm"><p class="doux petit" style="padding:12px">Chargement de la carte…</p></div>
    <div id="liste-comm"></div>
    ${gestion ? '<div id="stats-comm"></div>' : ''}`;
  const majSelects = () => {
    $('#f-secteur').innerHTML = '<option value="">Tous les secteurs</option>' + h.secteurs.filter((x) => !filtre.section || x.section_id === filtre.section).map((x) => `<option value="${x.id}" ${filtre.secteur === x.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('');
    $('#f-rameau').innerHTML = '<option value="">Tous les rameaux</option>' + h.rameaux.filter((x) => (!filtre.secteur || x.secteur_id === filtre.secteur) && (!filtre.section || h.secteurs.find((s) => s.id === x.secteur_id)?.section_id === filtre.section)).map((x) => `<option value="${x.id}" ${filtre.rameau === x.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('');
  };
  const visibles = () => validees.filter((c) => (!filtre.section || c.section?.id === filtre.section) && (!filtre.secteur || c.secteur?.id === filtre.secteur)
    && (!filtre.rameau || c.rameau_id === filtre.rameau) && (filtre.jour === '' || String(c.jour) === filtre.jour));
  let couche = null, L = null;
  const dessiner = () => {
    const l = visibles().map((c) => {
      const ref = exacts.get(c.id) || (c.lat_zone != null ? [c.lat_zone, c.lng_zone] : null);
      return { ...c, exact: exacts.has(c.id), dist: comm.position && ref ? distanceKm(comm.position, ref) : null };
    });
    l.sort((a, b) => comm.position ? ((a.dist ?? 1e9) - (b.dist ?? 1e9)) : ((b.inscrit - a.inscrit) || a.nom.localeCompare(b.nom, 'fr')));
    // La communion la plus proche de l'endroit où l'on se trouve, avec le contact du coordonnateur
    const proche = comm.position ? l.find((c) => c.dist != null) : null;
    $('#plus-proche').innerHTML = proche ? `<div class="carte comm-proche">
      <div class="doux petit">📍 La plus proche de vous · <b>${proche.dist < 0.03 ? 'vous y êtes' : fmtKm(proche.dist)}</b>${proche.exact ? '' : ' <span title="Distance jusqu\'à la zone approximative">(environ)</span>'}${comm.precision ? ` · votre position ± ${comm.precision} m` : ''}</div>
      <a href="#/communions/${proche.id}" style="color:inherit;text-decoration:none"><b class="comm-proche-nom">🏠 ${esc(proche.nom)}</b></a>
      <div class="doux petit">🗓 ${esc(quandComm(proche))} · 📍 ${esc([proche.quartier, proche.commune].filter(Boolean).join(', ') || 'Kinshasa')}</div>
      <div class="petit" style="margin-top:4px">👤 Coordonnateur : <b>${esc(proche.profils?.nom_complet || 'Membre')}</b>${telsCoord.get(proche.id) ? ` · ${esc(telsCoord.get(proche.id))}` : ''}</div>
      <div class="boutons" style="margin-top:8px">${contactsComm(proche)}${proche.exact ? `<a class="btn secondaire petit" href="https://www.google.com/maps/dir/?api=1&destination=${exacts.get(proche.id).join(',')}" target="_blank" rel="noopener">🧭 Itinéraire</a>` : lienItineraireZone(proche) ? `<a class="btn secondaire petit" href="${lienItineraireZone(proche)}" target="_blank" rel="noopener">🧭 Itinéraire (quartier)</a>` : ''}<a class="btn secondaire petit" href="#/communions/${proche.id}">Voir ›</a></div></div>` : '';
    $('#liste-comm').innerHTML = `<h3 style="margin:14px 0 8px">${l.length} communion${l.length > 1 ? 's' : ''}${comm.position ? ' · de la plus proche à la plus éloignée' : ''}</h3>` +
      (l.map((c) => `<a class="carte comm-carte ${c.inscrit ? 'inscrit' : ''}" href="#/communions/${c.id}">
        <span class="comm-pastille" style="background:${couleurSection(c.section?.id)}"></span>
        <div style="flex:1;min-width:0"><b>${esc(c.nom)}</b>${c.inscrit ? ' <span class="pg-etat ok">✓ Ma communion</span>' : enAttenteMoi.has(c.id) ? ' <span class="pg-etat retard">⏳ Inscription en attente</span>' : ''}
          <div class="doux petit">🗓 ${esc(quandComm(c))} · 📍 ${esc([c.quartier, c.commune].filter(Boolean).join(', ') || 'Kinshasa')}</div>
          <div class="doux petit">${esc([c.section?.nom, c.secteur?.nom, c.rameau?.nom].filter(Boolean).join(' › '))} · 👥 ${c.inscrits}</div></div>
        ${c.dist != null ? `<span class="comm-dist">${fmtKm(c.dist)}</span>` : '<span class="lea-fleche">›</span>'}</a>`).join('') || '<div class="vide"><span class="grand">🏠</span>Aucune communion ne correspond.<br><span class="petit">Vous coordonnez une communion ? Touchez « Je suis coordonnateur : créer ma communion ».</span></div>');
    if (!L || !comm.carte) return;
    couche?.remove(); couche = L.layerGroup().addTo(comm.carte);
    const pts = [];
    l.filter((c) => c.lat_zone != null).forEach((c) => {
      const col = couleurSection(c.section?.id); pts.push([c.lat_zone, c.lng_zone]);
      L.circle([c.lat_zone, c.lng_zone], { radius: 350, color: col, weight: 2, fillColor: col, fillOpacity: c.inscrit ? 0.45 : 0.25 }).addTo(couche)
        .bindPopup(`<b>${esc(c.nom)}</b><br>${esc(quandComm(c))}<br>${esc([c.quartier, c.commune].filter(Boolean).join(', '))}${c.dist != null ? '<br>≈ ' + fmtKm(c.dist) : ''}<br>👤 ${esc(c.profils?.nom_complet || '')}${telsCoord.get(c.id) ? `<br><a href="tel:${esc(telsCoord.get(c.id))}">📞 ${esc(telsCoord.get(c.id))}</a> · <a href="https://wa.me/${telsCoord.get(c.id).replace(/\D/g, '')}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${lienItineraireZone(c) ? `<br><a href="${lienItineraireZone(c)}" target="_blank" rel="noopener">🧭 Itinéraire vers le quartier</a>` : ''}<br><a href="#/communions/${c.id}">Voir la communion ›</a>`);
    });
    if (comm.position) { L.circleMarker(comm.position, { radius: 8, color: '#fff', weight: 3, fillColor: '#1e88c7', fillOpacity: 1 }).addTo(couche).bindPopup('Vous êtes ici'); pts.push(comm.position); }
    if (pts.length) comm.carte.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 15 }); else comm.carte.setView(KINSHASA, 11);
  };
  $('#f-section').onchange = (e) => { filtre.section = e.target.value; filtre.secteur = ''; filtre.rameau = ''; majSelects(); dessiner(); };
  $('#f-secteur').onchange = (e) => { filtre.secteur = e.target.value; filtre.rameau = ''; majSelects(); dessiner(); };
  $('#f-rameau').onchange = (e) => { filtre.rameau = e.target.value; dessiner(); };
  $('#f-jour').onchange = (e) => { filtre.jour = e.target.value; dessiner(); };
  const localiser = async (b) => {
    if (b) { b.disabled = true; b.textContent = '📍 Recherche du GPS…'; }
    try {
      const m = await maPositionPrecise((x) => {
        comm.position = x.pt; comm.precision = x.precision;
        if (b) b.textContent = `📍 ± ${x.precision} m… on affine`;
        if ($('#liste-comm')) dessiner();
      });
      comm.position = m.pt; comm.precision = m.precision; if ($('#liste-comm')) dessiner();
      if (b) toast(`📍 Position trouvée (± ${m.precision} m) : communions classées de la plus proche à la plus éloignée.`);
    } catch (err) { if (b) toast(err.message, true); }
    finally { if (b && document.body.contains(b)) { b.disabled = false; b.textContent = '📍 Près de moi'; } }
  };
  $('#pres-de-moi').onclick = (e) => localiser(e.currentTarget);
  majSelects(); dessiner();
  // Localisation automatique si le croyant l'a déjà autorisée : on montre tout de suite la communion la plus proche
  try {
    const perm = await navigator.permissions?.query?.({ name: 'geolocation' });
    if (perm?.state === 'granted' && !comm.position) localiser($('#pres-de-moi'));
  } catch (_) {}
  try {
    L = await chargerLeaflet();
    if (!$('#carte-comm')) return;
    $('#carte-comm').innerHTML = '';
    comm.carte = L.map('carte-comm', { zoomControl: true, attributionControl: true }).setView(KINSHASA, 11);
    fondCarte(L, comm.carte); dessiner();
  } catch (err) { if ($('#carte-comm')) { $('#carte-comm').style.height = 'auto'; $('#carte-comm').style.minHeight = '0'; $('#carte-comm').innerHTML = `<p class="doux petit" style="padding:12px">🗺 ${esc(err.message)} La liste reste disponible ci-dessous.</p>`; } }
  if (gestion) statsCommunions($('#stats-comm'), h, toutes);
}
function statsCommunions(zone, h, toutes) {
  if (!zone) return;
  const v = toutes.filter((c) => c.statut === 'validee');
  const ligne = (nom, l, niv) => `<div class="oj-ligne niv-${niv}"><span>${nom}</span><span class="doux"><b>${l.length}</b> communion${l.length > 1 ? 's' : ''} · 👥 <b>${l.reduce((n, c) => n + c.inscrits, 0)}</b></span></div>`;
  zone.innerHTML = `<h3 style="margin:18px 0 8px">📊 Cartographie (administration)</h3><div class="carte outil-jauge">
    ${ligne('<b>Total</b>', v, 0)}
    ${h.sections.map((sc) => ligne('🔷 ' + esc(sc.nom), v.filter((c) => c.section?.id === sc.id), 1) +
      h.secteurs.filter((se) => se.section_id === sc.id).map((se) => ligne('— ' + esc(se.nom), v.filter((c) => c.secteur?.id === se.id), 2) +
        h.rameaux.filter((r) => r.secteur_id === se.id).map((r) => ligne('· ' + esc(r.nom), v.filter((c) => c.rameau_id === r.id), 3)).join('')).join('')).join('')}
    </div>`;
}
async function vueUneCommunion(id) {
  chargement();
  const uid = etat.session.user.id, gestion = estAdmin() || estModerateur();
  const [h, { data: c, error }, { data: comptes }] = await Promise.all([
    chargerHierarchie(), sb.from('communions').select('*, profils!hote_id(id, nom_complet, photo_path)').eq('id', id).maybeSingle(), sb.rpc('compte_communions')]);
  if (error) throw error;
  if (!c) { vue.innerHTML = '<div class="vide"><span class="grand">🏠</span>Communion introuvable.<br><a href="#/communions">← Toutes les communions</a></div>'; return; }
  const ch = cheminComm(h, c.rameau_id), hote = c.hote_id === uid;
  const [{ data: inscr }, { data: lieu }, { data: telCoord }] = await Promise.all([
    sb.from('communion_membres').select('profil_id, inscrit_le, statut, profils!profil_id(nom_complet, photo_path)').eq('communion_id', id).order('inscrit_le'),
    sb.from('communions_lieux').select('*').eq('communion_id', id).maybeSingle(),
    sb.rpc('telephone_coordonnateur', { p_communion: id })]);
  const telC = (typeof telCoord === 'string' ? telCoord : '').replace(/[^\d+]/g, '');
  const tousInscr = inscr || [], inscrits = tousInscr.filter((x) => x.statut === 'approuve'), attente = tousInscr.filter((x) => x.statut === 'en_attente');
  const moiInscrit = inscrits.some((x) => x.profil_id === uid), moiAttente = attente.some((x) => x.profil_id === uid);
  const { data: demandes } = await sb.from('demandes_coordination').select('id, profil_id, message, statut, cree_le, profils!profil_id(nom_complet, photo_path)').eq('communion_id', id).eq('statut', 'en_attente').order('cree_le');
  const maDemande = (demandes || []).find((x) => x.profil_id === uid);
  const nbInscrits = (comptes || []).find((x) => x.communion_id === id)?.inscrits ?? inscrits.length;
  const voitListe = hote || gestion || moiInscrit;
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="#/communions">← Toutes les communions</a></p>
    <h1 style="margin:0 0 4px">🏠 ${esc(c.nom)}</h1>
    <p class="doux" style="margin:0 0 10px">${esc([ch.section?.nom, ch.secteur?.nom, ch.rameau?.nom].filter(Boolean).join(' › '))}</p>
    ${c.statut !== 'validee' ? `<div class="carte comm-attente"><b>${c.statut === 'en_attente' ? '⏳ En attente de validation' : '✕ Non validée'}</b><p class="doux petit" style="margin:4px 0 0">${c.statut === 'en_attente' ? 'Elle apparaîtra sur la carte une fois validée par l\'administration.' : 'Modifiez-la puis elle repassera en validation.'}</p>
      ${gestion ? '<div class="boutons" style="margin-top:8px"><button class="btn petit" id="comm-valider">✓ Valider</button><button class="btn secondaire petit" id="comm-refuser">✕ Refuser</button></div>' : ''}</div>` : ''}
    <div class="carte comm-infos">
      <div class="oj-ligne"><span>🗓 Rencontre</span><b>${esc(quandComm(c))}</b></div>
      <div class="oj-ligne"><span>📍 Zone</span><b>${esc([c.quartier, c.commune].filter(Boolean).join(', ') || 'Kinshasa')}</b></div>
      ${c.langue ? `<div class="oj-ligne"><span>🗣 Langue</span><b>${esc(c.langue)}</b></div>` : ''}
      <div class="oj-ligne"><span>👤 Coordonnateur</span><a href="#/membre/${c.hote_id}"><b>${esc(c.profils?.nom_complet || 'Membre')}</b></a></div>
      ${telC ? `<div class="oj-ligne"><span>📞 Téléphone</span><a href="tel:${esc(telC)}"><b>${esc(telCoord)}</b></a></div>` : ''}
      ${!hote ? `<div class="boutons" style="margin-top:10px">${telC ? `<a class="btn petit" href="tel:${esc(telC)}">📞 Appeler</a><a class="btn secondaire petit" href="https://wa.me/${telC.replace(/\D/g, '')}" target="_blank" rel="noopener">💬 WhatsApp</a>` : ''}<button class="btn secondaire petit" id="comm-ecrire">✉️ Écrire au coordonnateur</button></div>` : ''}
      <div class="oj-ligne"><span>👥 Inscrits</span><b>${nbInscrits}</b></div>
      ${c.description ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(c.description)}</p>` : ''}
    </div>
    ${lieu ? `<div class="carte comm-infos"><b>🔒 Adresse exacte</b> <span class="doux petit">(visible par les inscrits)</span>
      ${lieu.adresse ? `<p style="margin:6px 0">${esc(lieu.adresse)}</p>` : ''}
      <div class="boutons"><a class="btn petit" href="https://www.google.com/maps/dir/?api=1&destination=${lieu.lat},${lieu.lng}" target="_blank" rel="noopener">🧭 Itinéraire</a>
      <a class="btn secondaire petit" href="https://www.openstreetmap.org/?mlat=${lieu.lat}&mlon=${lieu.lng}#map=18/${lieu.lat}/${lieu.lng}" target="_blank" rel="noopener">🗺 Voir le point</a></div></div>`
      : c.statut === 'validee' && !hote ? `<div class="carte comm-infos"><b>🧭 Se rendre dans le quartier</b>
        <p class="doux petit" style="margin:4px 0 8px">L'itinéraire vous mène dans la zone de la communion (à quelques centaines de mètres de la maison). Sur place, appelez le coordonnateur pour être guidé. 🔒 L'adresse exacte s'affiche une fois votre inscription approuvée.</p>
        ${lienItineraireZone(c) ? `<a class="btn petit" href="${lienItineraireZone(c)}" target="_blank" rel="noopener">🧭 Itinéraire vers le quartier</a>` : '<span class="doux petit">Zone pas encore placée sur la carte.</span>'}</div>` : ''}
    <div class="boutons" style="margin:12px 0">
      ${!hote && c.statut === 'validee' ? (moiInscrit ? '<button class="btn secondaire" id="comm-quitter">Se désinscrire</button>'
        : moiAttente ? '<button class="btn secondaire" id="comm-quitter">⏳ En attente du coordonnateur · annuler</button>'
        : '<button class="btn" id="comm-rejoindre">✅ Demander à m\'inscrire</button>') : ''}
      ${(hote || gestion || moiInscrit) && c.statut === 'validee' ? '<a class="btn secondaire" href="#/communions/annonces">📢 Annonces</a>' : ''}
      ${hote || gestion ? `<a class="btn secondaire" href="#/communions/modifier-${c.id}">✏ Modifier</a>` : ''}
      ${!hote && c.statut === 'validee' ? (maDemande ? '<button class="btn secondaire" id="comm-annuler-demande">⏳ Demande de coordination envoyée · annuler</button>' : '<button class="btn secondaire" id="comm-coordonner">🙋 Devenir coordonnateur</button>') : ''}
      ${hote || gestion ? '<button class="btn danger" id="comm-suppr">🗑</button>' : ''}
    </div>
    ${gestion && (demandes || []).length ? `<div class="carte comm-attente"><b>🙋 Demandes pour devenir coordonnateur (${demandes.length})</b>
      <p class="doux petit" style="margin:4px 0 6px">Si vous acceptez, l'actuel coordonnateur (${esc(c.profils?.nom_complet || '')}) est remplacé et prévenu.</p>
      ${demandes.map((d) => `<div class="comm-membre">${avatar(d.profils?.nom_complet, d.profils?.photo_path, 'avatar petit-avatar', d.profil_id)}<div style="flex:1;min-width:0"><a href="#/membre/${d.profil_id}"><b>${esc(d.profils?.nom_complet || 'Membre')}</b></a>${d.message ? `<div class="doux petit">« ${esc(d.message)} »</div>` : ''}</div>
        <button class="btn petit" data-demande-ok="${d.id}">Accepter</button><button class="lien-bouton petit" data-demande-non="${d.id}">Refuser</button></div>`).join('')}</div>` : ''}
    ${(hote || gestion) && attente.length ? `<div class="carte comm-attente"><b>🙋 Demandes d'inscription (${attente.length})</b>
      <p class="doux petit" style="margin:4px 0 6px">Approuvez les croyants que vous accueillez : ils verront alors l'adresse exacte et la liste des inscrits.</p>
      ${attente.map((x) => `<div class="comm-membre">${avatar(x.profils?.nom_complet, x.profils?.photo_path, 'avatar petit-avatar', x.profil_id)}<a href="#/membre/${x.profil_id}" style="flex:1">${esc(x.profils?.nom_complet || 'Membre')}</a>
        <button class="btn petit" data-approuver="${x.profil_id}">Approuver</button><button class="lien-bouton petit" data-retirer-membre="${x.profil_id}" data-refus="1" style="color:var(--rouge)">Refuser</button></div>`).join('')}</div>` : ''}
    ${voitListe ? `<h3>👥 Inscrits (${inscrits.length})</h3>${inscrits.map((x) => `<div class="comm-membre">${avatar(x.profils?.nom_complet, x.profils?.photo_path, 'avatar petit-avatar', x.profil_id)}<a href="#/membre/${x.profil_id}" style="flex:1">${esc(x.profils?.nom_complet || 'Membre')}</a><span class="doux petit">${dateCourte(x.inscrit_le)}</span>${(hote || gestion) && x.profil_id !== uid ? `<button class="lien-bouton petit" data-retirer-membre="${x.profil_id}" style="color:var(--rouge)">Retirer</button>` : ''}</div>`).join('') || '<p class="doux">Personne pour le moment.</p>'}` : ''}`;
  $('#comm-rejoindre')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const { error: er } = await sb.from('communion_membres').insert({ communion_id: id, profil_id: uid });
    if (er) { e.currentTarget.disabled = false; return erreur(er); }
    toast('🙋 Demande envoyée : le coordonnateur doit l\'approuver. Vous serez prévenu.'); vueUneCommunion(id);
  });
  $('#comm-ecrire')?.addEventListener('click', () => {
    if (contactDirectPermis(c.hote_id)) location.hash = `#/messages/${c.hote_id}/communion/${c.id}`;
    else laisserMessagePage(c.hote_id, c.profils?.nom_complet);
  });
  $('#comm-coordonner')?.addEventListener('click', () => {
    ouvrirModale(`<h2 style="margin-top:0">🙋 Devenir coordonnateur</h2>
      <p>Vous demandez à coordonner « <b>${esc(c.nom)}</b> ». Si l'administration accepte, vous remplacerez l'actuel coordonnateur.</p>
      <textarea id="dc-message" maxlength="500" rows="3" placeholder="Expliquez en quelques mots (ex. : l'ancien coordonnateur a déménagé, le rameau m'a désigné…)"></textarea>
      <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="dc-envoyer">Envoyer la demande</button></div>`);
    $('#dc-envoyer').onclick = async (e) => {
      e.currentTarget.disabled = true;
      const { error: er } = await sb.from('demandes_coordination').insert({ communion_id: id, profil_id: uid, message: $('#dc-message').value.trim() || null });
      if (er) { e.currentTarget.disabled = false; return erreur(/duplicate|unique/i.test(er.message) ? new Error('Vous avez déjà une demande en attente.') : er); }
      fermerModale(); toast('🙋 Demande envoyée à l\'administration.'); vueUneCommunion(id);
    };
  });
  $('#comm-annuler-demande')?.addEventListener('click', async () => {
    const { error: er } = await sb.from('demandes_coordination').delete().eq('id', maDemande.id);
    if (er) return erreur(er); toast('Demande annulée.'); vueUneCommunion(id);
  });
  vue.querySelectorAll('[data-demande-ok], [data-demande-non]').forEach((b) => b.onclick = async () => {
    const ok = !!b.dataset.demandeOk;
    if (ok && !confirm('Confier la coordination à ce croyant ? L\'actuel coordonnateur sera remplacé.')) return;
    const { error: er } = await sb.rpc('traiter_demande_coordination', { p_demande: b.dataset.demandeOk || b.dataset.demandeNon, p_accepter: ok });
    if (er) return erreur(er); toast(ok ? '✓ Nouveau coordonnateur nommé.' : 'Demande refusée.'); vueUneCommunion(id);
  });
  $('#comm-quitter')?.addEventListener('click', async () => {
    if (!confirm(moiAttente ? 'Annuler votre demande d\'inscription ?' : 'Vous désinscrire de cette communion ?')) return;
    const { error: er } = await sb.from('communion_membres').delete().eq('communion_id', id).eq('profil_id', uid);
    if (er) return erreur(er); toast('Désinscription faite.'); vueUneCommunion(id);
  });
  vue.querySelectorAll('[data-approuver]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    const { error: er } = await sb.from('communion_membres').update({ statut: 'approuve' }).eq('communion_id', id).eq('profil_id', b.dataset.approuver);
    if (er) { b.disabled = false; return erreur(er); }
    toast('✓ Inscription approuvée : le croyant est prévenu.'); vueUneCommunion(id);
  });
  vue.querySelectorAll('[data-retirer-membre]').forEach((b) => b.onclick = async () => {
    if (!confirm(b.dataset.refus ? 'Refuser cette demande d\'inscription ?' : 'Retirer ce croyant de la communion ?')) return;
    const { error: er } = await sb.from('communion_membres').delete().eq('communion_id', id).eq('profil_id', b.dataset.retirerMembre);
    if (er) return erreur(er); vueUneCommunion(id);
  });
  const statut = async (s) => { const { error: er } = await sb.from('communions').update({ statut: s }).eq('id', id); if (er) return erreur(er); toast(s === 'validee' ? '✓ Communion validée : elle apparaît sur la carte.' : 'Communion refusée.'); vueUneCommunion(id); };
  $('#comm-valider')?.addEventListener('click', () => statut('validee'));
  $('#comm-refuser')?.addEventListener('click', () => statut('refusee'));
  $('#comm-suppr')?.addEventListener('click', async () => {
    if (!confirm(`Supprimer définitivement la communion « ${c.nom} » et ses inscriptions ?`)) return;
    const { error: er } = await sb.from('communions').delete().eq('id', id);
    if (er) return erreur(er); toast('Communion supprimée.'); location.hash = '#/communions';
  });
}
function communionExisteDeja(id, nom, bouton) {
  if (bouton) bouton.disabled = false;
  ouvrirModale(`<h2 style="margin-top:0">🏠 Cette communion existe déjà</h2>
    <p>« <b>${esc(nom || 'Communion')}</b> » est déjà enregistrée dans ce rameau (même nom, même lieu ou même adresse). La création est refusée pour éviter les doublons.</p>
    <p class="doux petit">Si c'est vous qui la coordonnez maintenant, ouvrez-la et touchez <b>« 🙋 Devenir coordonnateur »</b> : l'administration validera le changement.</p>
    ${id ? `<a class="btn plein" href="#/communions/${id}" data-fermer>Ouvrir cette communion</a>` : ''}
    <button class="btn secondaire plein" style="margin-top:8px" data-fermer>Fermer</button>`);
}
async function formulaireCommunion(id = null) {
  chargement();
  const uid = etat.session.user.id;
  const h = await chargerHierarchie();
  let c = null, lieu = null;
  if (id) {
    ({ data: c } = await sb.from('communions').select('*').eq('id', id).maybeSingle());
    ({ data: lieu } = await sb.from('communions_lieux').select('*').eq('communion_id', id).maybeSingle());
    if (!c) { vue.innerHTML = '<div class="vide">Communion introuvable.</div>'; return; }
  }
  const ch = c ? cheminComm(h, c.rameau_id) : {};
  let point = lieu ? [lieu.lat, lieu.lng] : null;
  const choix = (liste, sel, nouveau) => `${liste.map((x) => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}<option value="+">＋ ${nouveau}</option>`;
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="${id ? '#/communions/' + id : '#/communions'}">← Retour</a></p>
    <h1 style="margin:0 0 4px">${id ? '✏ Modifier la communion' : '🏡 Créer ma communion'}</h1>
    <p class="doux petit" style="margin-top:0">${id ? '' : 'Vous êtes le coordonnateur de cette communion. Elle sera vérifiée par l\'administration avant d\'apparaître sur la carte. Si elle existe déjà dans l\'application, ouvrez-la et demandez à en devenir coordonnateur.'}</p>
    <label>Nom de la communion<input id="cf-nom" maxlength="80" value="${esc(c?.nom || '')}" placeholder="Ex. Communion de Kinsuka Pêcheur"></label>
    <label>Section<select id="cf-section"><option value="">— Choisir —</option>${choix(h.sections, ch.section?.id, 'Nouvelle section')}</select></label>
    <input id="cf-section-nouv" class="cache" maxlength="60" placeholder="Nom de la nouvelle section">
    <label>Secteur<select id="cf-secteur"></select></label><input id="cf-secteur-nouv" class="cache" maxlength="60" placeholder="Nom du nouveau secteur">
    <label>Rameau<select id="cf-rameau"></select></label><input id="cf-rameau-nouv" class="cache" maxlength="60" placeholder="Nom du nouveau rameau">
    <div style="display:flex;gap:8px"><label style="flex:1">Commune<input id="cf-commune" maxlength="60" value="${esc(c?.commune || '')}" placeholder="Ex. Ngaliema"></label>
      <label style="flex:1">Quartier<input id="cf-quartier" maxlength="80" value="${esc(c?.quartier || '')}" placeholder="Ex. Kinsuka"></label></div>
    <div style="display:flex;gap:8px"><label style="flex:1">Jour<select id="cf-jour"><option value="">—</option>${JOURS_SEM.map((j, i) => `<option value="${i}" ${c?.jour === i ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
      <label style="flex:1">Heure<span class="choix-heure"><select id="cf-h"><option value="">—</option>${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${c?.heure && Number(c.heure.slice(0, 2)) === h ? 'selected' : ''}>${String(h).padStart(2, '0')} h</option>`).join('')}</select>
        <select id="cf-m">${['00', '15', '30', '45'].map((m) => `<option ${c?.heure?.slice(3, 5) === m ? 'selected' : ''}>${m}</option>`).join('')}</select></span></label></div>
    <p class="doux petit" style="margin:2px 0 0">Heure sur 24 h : 18 h = 6 heures du soir.</p>
    <label>Langue<select id="cf-langue"><option value="">—</option>${LANGUES_COMM.map((l) => `<option ${c?.langue === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Présentation (facultatif)<textarea id="cf-desc" maxlength="500" rows="3" placeholder="Ce qu'on vit ensemble, qui est le bienvenu…">${esc(c?.description || '')}</textarea></label>
    <h3 style="margin:14px 0 4px">📍 Lieu exact</h3>
    <p class="doux petit" style="margin:0 0 6px">🔒 Le point exact et l'adresse ne sont montrés qu'aux inscrits. Sur la carte publique, seule une zone approximative (à quelques centaines de mètres) apparaît.</p>
    <button class="btn secondaire petit" id="cf-ma-pos" type="button">📍 Utiliser ma position actuelle (sur place)</button>
    <p class="doux petit" style="margin:6px 0">💡 Si le point n'est pas exactement sur la maison : <b>touchez la carte</b> au bon endroit ou <b>faites glisser le point</b>. La vue <b>🛰 Satellite</b> (en haut à droite de la carte) aide à reconnaître les toits.</p>
    <div id="cf-carte" class="carte-comm petite"><p class="doux petit" style="padding:12px">Chargement de la carte… Touchez la carte pour placer le point.</p></div>
    <p class="doux petit" id="cf-point">${point ? '✓ Point placé.' : 'Touchez la carte pour placer le point, ou utilisez votre position.'}</p>
    <label>Adresse précise (visible des inscrits)<input id="cf-adresse" maxlength="200" value="${esc(lieu?.adresse || '')}" placeholder="Ex. Av. … n° …, près de …"></label>
    <button class="btn plein" id="cf-ok" style="margin-top:12px">${id ? 'Enregistrer' : 'Envoyer pour validation'}</button>`;
  const remplir = (sel, liste, valeur, nouveau) => { $(sel).innerHTML = '<option value="">— Choisir —</option>' + choix(liste, valeur, nouveau); };
  const majNiveaux = () => {
    const sc = $('#cf-section').value, se = $('#cf-secteur').value;
    $('#cf-section-nouv').classList.toggle('cache', sc !== '+');
    remplir('#cf-secteur', sc && sc !== '+' ? h.secteurs.filter((x) => x.section_id === sc) : [], se, 'Nouveau secteur');
    if (se && [...$('#cf-secteur').options].some((o) => o.value === se)) $('#cf-secteur').value = se;
    const se2 = $('#cf-secteur').value;
    $('#cf-secteur-nouv').classList.toggle('cache', se2 !== '+');
    const ra = $('#cf-rameau').value;
    remplir('#cf-rameau', se2 && se2 !== '+' ? h.rameaux.filter((x) => x.secteur_id === se2) : [], ra, 'Nouveau rameau');
    if (ra && [...$('#cf-rameau').options].some((o) => o.value === ra)) $('#cf-rameau').value = ra;
    $('#cf-rameau-nouv').classList.toggle('cache', $('#cf-rameau').value !== '+');
  };
  remplir('#cf-secteur', ch.section ? h.secteurs.filter((x) => x.section_id === ch.section.id) : [], ch.secteur?.id, 'Nouveau secteur');
  remplir('#cf-rameau', ch.secteur ? h.rameaux.filter((x) => x.secteur_id === ch.secteur.id) : [], c?.rameau_id, 'Nouveau rameau');
  ['#cf-section', '#cf-secteur', '#cf-rameau'].forEach((q) => $(q).onchange = majNiveaux);
  let L = null, carte = null, marque = null, cerclePrecision = null;
  const placer = (pt, centrer = true, precision = null) => {
    point = pt;
    $('#cf-point').innerHTML = `✓ Point placé (${pt[0].toFixed(5)}, ${pt[1].toFixed(5)})${precision ? ` · précision ± ${precision} m${precision > 60 ? ' <b style="color:#d9822b">— faible : ajustez le point à la main</b>' : ''}` : ' · placé à la main'}.`;
    if (!carte) return;
    const icone = L.divIcon({ className: 'point-communion', html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 13] });
    if (marque) marque.setLatLng(pt);
    else {
      marque = L.marker(pt, { draggable: true, icon: icone, autoPan: true }).addTo(carte);
      marque.on('dragend', () => { const ll = marque.getLatLng(); cerclePrecision?.remove(); cerclePrecision = null; placer([ll.lat, ll.lng], false); });
    }
    cerclePrecision?.remove(); cerclePrecision = null;
    if (precision && precision > 10) cerclePrecision = L.circle(pt, { radius: precision, color: '#1e88c7', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(carte);
    if (centrer) carte.setView(pt, precision && precision > 150 ? 16 : 18);
  };
  $('#cf-ma-pos').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = '📍 Recherche du GPS… (jusqu\'à 20 s)';
    try {
      const m = await maPositionPrecise((x) => { placer(x.pt, true, x.precision); b.textContent = `📍 Précision ± ${x.precision} m… on affine`; });
      placer(m.pt, true, m.precision);
      toast(m.precision <= 30 ? `📍 Position trouvée (± ${m.precision} m).` : `📍 Précision ± ${m.precision} m : vérifiez et ajustez le point.`, m.precision > 60);
    } catch (err) { toast(err.message, true); } finally { b.disabled = false; b.textContent = '📍 Utiliser ma position actuelle (sur place)'; }
  };
  try {
    L = await chargerLeaflet();
    if ($('#cf-carte')) {
      $('#cf-carte').innerHTML = '';
      carte = L.map('cf-carte').setView(point || KINSHASA, point ? 18 : 11); fondCarte(L, carte);
      carte.on('click', (ev) => placer([ev.latlng.lat, ev.latlng.lng], false));
      if (point) placer(point);
    }
  } catch (err) { if ($('#cf-carte')) $('#cf-carte').innerHTML = `<p class="doux petit" style="padding:12px">🗺 ${esc(err.message)} Utilisez « Ma position actuelle ».</p>`; }
  const creerNiveau = async (table, champs) => {
    const { data, error } = await sb.from(table).insert(champs).select('id').single();
    if (!error) return data.id;
    if (/duplicate|unique/i.test(error.message)) {   // existe déjà : on le reprend
      const q = sb.from(table).select('id').ilike('nom', champs.nom.trim());
      const { data: d2 } = await (champs.section_id ? q.eq('section_id', champs.section_id) : champs.secteur_id ? q.eq('secteur_id', champs.secteur_id) : q).limit(1);
      if (d2?.[0]) return d2[0].id;
    }
    throw error;
  };
  $('#cf-ok').onclick = async (e) => {
    const b = e.currentTarget, nom = $('#cf-nom').value.trim();
    if (!nom) return toast('Donnez un nom à la communion.', true);
    if (!point) return toast('Placez le lieu sur la carte ou utilisez votre position.', true);
    b.disabled = true;
    try {
      let sc = $('#cf-section').value, se = $('#cf-secteur').value, ra = $('#cf-rameau').value;
      if (!sc) throw new Error('Choisissez la section.');
      if (sc === '+') { const n = $('#cf-section-nouv').value.trim(); if (!n) throw new Error('Nom de la nouvelle section ?'); sc = await creerNiveau('sections', { nom: n }); se = '+'; ra = '+'; }
      if (!se) throw new Error('Choisissez le secteur.');
      if (se === '+') { const n = $('#cf-secteur-nouv').value.trim(); if (!n) throw new Error('Nom du nouveau secteur ?'); se = await creerNiveau('secteurs', { section_id: sc, nom: n }); ra = '+'; }
      if (!ra) throw new Error('Choisissez le rameau.');
      if (ra === '+') { const n = $('#cf-rameau-nouv').value.trim(); if (!n) throw new Error('Nom du nouveau rameau ?'); ra = await creerNiveau('rameaux', { secteur_id: se, nom: n }); }
      const v = { nom, rameau_id: ra, commune: $('#cf-commune').value.trim() || null, quartier: $('#cf-quartier').value.trim() || null,
        jour: $('#cf-jour').value === '' ? null : Number($('#cf-jour').value), heure: $('#cf-h').value === '' ? null : `${String($('#cf-h').value).padStart(2, '0')}:${$('#cf-m').value}`,
        langue: $('#cf-langue').value || null, description: $('#cf-desc').value.trim() || null };
      let cid = id;
      if (id) { const { error } = await sb.from('communions').update(v).eq('id', id); if (error) throw error; }
      else {
        const { data, error } = await sb.from('communions').insert({ ...v, hote_id: uid, statut: 'en_attente' }).select('id').single();
        if (error) {
          if (/duplicate|unique|communions_nom_unique/i.test(error.message)) {
            const { data: ex } = await sb.from('communions').select('id, nom').eq('rameau_id', ra).ilike('nom', nom).limit(1);
            return communionExisteDeja(ex?.[0]?.id, ex?.[0]?.nom || nom, b);
          }
          throw error;
        }
        cid = data.id;
      }
      const { error: el } = await sb.from('communions_lieux').upsert({ communion_id: cid, lat: point[0], lng: point[1], adresse: $('#cf-adresse').value.trim() || null, modifie_le: new Date().toISOString() });
      if (el) {
        const m = /COMMUNION_EXISTE:([0-9a-f-]{36}):(.*)/.exec(el.message || '');
        if (m) { if (!id) await sb.from('communions').delete().eq('id', cid); return communionExisteDeja(m[1], m[2], b); }
        if (!id) await sb.from('communions').delete().eq('id', cid);
        throw el;
      }
      if (!id) await sb.from('communion_membres').insert({ communion_id: cid, profil_id: uid }).then(() => {}, () => {});
      toast(id ? '✓ Communion enregistrée.' : '🙏 Merci ! Votre communion est envoyée pour validation.');
      location.hash = '#/communions/' + cid;
    } catch (err) { erreur(err); b.disabled = false; }
  };
}

// =========================================================
// PLAYLISTS PERSONNELLES : artistes offerts (Theway-musique) pour tous, autres artistes pour les abonnés Premium
// =========================================================
const ajoutableEnPlaylist = (t) => estAbonne() || artisteGratuit(t?.artistes?.id || t?.artiste_id);
const nomsOfferts = () => 'Theway-musique';
async function ajouterAPlaylist(t) {
  if (!ajoutableEnPlaylist(t)) {
    return ouvrirModale(`<h2 style="margin-top:0">🎶 Réservé aux abonnés Premium</h2>
      <p>Les chansons de <b>${esc(nomsOfferts())}</b> s'ajoutent librement à vos playlists.</p>
      <p>Pour ajouter des chansons d'autres artistes comme <b>${esc(t.artistes?.nom_scene || 'cet artiste')}</b>, il faut l'abonnement Premium.</p>
      ${MODE_PLAY ? '' : '<a class="btn plein" href="#/abonnement" data-fermer>⭐ Voir l\'abonnement Premium</a>'}
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
  }
  ouvrirModale('<p class="doux">Chargement…</p>');
  const [{ data: listes }, { data: deja }] = await Promise.all([
    sb.from('playlists').select('id, nom, playlist_titres(count)').order('modifie_le', { ascending: false }),
    sb.from('playlist_titres').select('playlist_id').eq('titre_id', t.id)]);
  const dedans = new Set((deja || []).map((x) => x.playlist_id));
  ouvrirModale(`<h2 style="margin-top:0">➕ Ajouter « ${esc(t.titre)} »</h2>
    <div class="liste liste-simple" id="choix-playlists">${(listes || []).map((l) => `<button class="ligne-playlist ${dedans.has(l.id) ? 'dedans' : ''}" data-pl="${l.id}">
        <span class="pl-ico">🎶</span><span class="pl-nom"><b>${esc(l.nom)}</b><small class="doux">${l.playlist_titres?.[0]?.count || 0} chanson(s)</small></span>
        <span class="pl-etat">${dedans.has(l.id) ? '✓ ajoutée' : '＋'}</span></button>`).join('') || '<p class="doux">Vous n\'avez pas encore de playlist.</p>'}</div>
    <div style="display:flex;gap:8px;margin-top:10px"><input id="nouvelle-pl" maxlength="60" placeholder="Nom d'une nouvelle playlist" style="flex:1"><button class="btn petit" id="creer-pl">Créer</button></div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  const ajouter = async (plId) => {
    const { count } = await sb.from('playlist_titres').select('titre_id', { count: 'exact', head: true }).eq('playlist_id', plId);
    const { error } = await sb.from('playlist_titres').insert({ playlist_id: plId, titre_id: t.id, position: count || 0 });
    if (error && !/duplicate|unique/i.test(error.message)) return erreur(error);
    toast('🎶 Ajoutée à la playlist.');
    ajouterAPlaylist(t);
  };
  $('#choix-playlists').onclick = (e) => { const b = e.target.closest('[data-pl]'); if (b && !b.classList.contains('dedans')) ajouter(b.dataset.pl); };
  $('#creer-pl').onclick = async () => {
    const nom = $('#nouvelle-pl').value.trim(); if (!nom) return toast('Donnez un nom à la playlist.', true);
    const { data, error } = await sb.from('playlists').insert({ nom }).select('id').single();
    if (error) return erreur(error);
    ajouter(data.id);
  };
}
async function choisirChansonsPlaylist(pl, dejaIds, apres) {
  const deja = new Set(dejaIds); let ajouts = 0;
  ouvrirModale('<p class="doux">Chargement des chansons…</p>');
  const { data, error } = await sb.from('titres').select('id, titre, artiste_id, pochette_path, duree_sec, artistes(id, nom_scene)').eq('statut', 'publie').order('titre');
  if (error) { fermerModale(); return erreur(error); }
  // Chansons offertes (Theway-musique) d'abord
  const tous = (data || []).sort((a, b) => (artisteGratuit(b.artistes?.id || b.artiste_id) ? 1 : 0) - (artisteGratuit(a.artistes?.id || a.artiste_id) ? 1 : 0));
  const prem = estAbonne();
  ouvrirModale(`<h2 style="margin-top:0">＋ Ajouter à « ${esc(pl.nom)} »</h2>
    <input id="cherche-chanson" placeholder="🔍 Rechercher un titre ou un artiste" autocomplete="off">
    <p class="doux petit" id="info-choix" style="margin:6px 0">${prem ? 'Abonné Premium : toutes les chansons sont disponibles.' : '🔒 Chansons des autres artistes : réservées aux abonnés Premium.'}</p>
    <div id="choix-chansons" class="choix-chansons"></div>
    <button class="btn plein" style="margin-top:10px" id="choix-fini">Terminé</button>`);
  const dessiner = () => {
    const q = $('#cherche-chanson').value.trim().toLowerCase();
    const liste = tous.filter((t) => !q || (t.titre + ' ' + (t.artistes?.nom_scene || '')).toLowerCase().includes(q)).slice(0, 150);
    $('#choix-chansons').innerHTML = liste.map((t) => {
      const ok = prem || artisteGratuit(t.artistes?.id || t.artiste_id), dedans = deja.has(t.id);
      return `<div class="choix-chanson ${ok ? '' : 'verrou'}">${imgPochette(t.pochette_path)}
        <div class="lt-infos"><div class="lt-titre">${esc(t.titre)}</div><div class="lt-artiste">${esc(t.artistes?.nom_scene || '')}${t.duree_sec ? ' · ' + duree(t.duree_sec) : ''}</div></div>
        <button class="btn-choix ${dedans ? 'dedans' : ''}" data-ajout="${t.id}" ${dedans ? 'disabled' : ''}>${dedans ? '✓' : ok ? '＋' : '🔒'}</button></div>`;
    }).join('') || '<p class="doux">Aucune chanson trouvée.</p>';
  };
  dessiner();
  $('#cherche-chanson').oninput = dessiner;
  $('#choix-chansons').onclick = async (e) => {
    const b = e.target.closest('[data-ajout]'); if (!b || b.disabled) return;
    const t = tous.find((x) => x.id === b.dataset.ajout);
    if (!prem && !artisteGratuit(t.artistes?.id || t.artiste_id)) return toast(`« ${t.artistes?.nom_scene || 'Cet artiste'} » : réservé aux abonnés Premium.`, true);
    b.disabled = true;
    const { error: er } = await sb.from('playlist_titres').insert({ playlist_id: pl.id, titre_id: t.id, position: deja.size });
    if (er && !/duplicate|unique/i.test(er.message)) { b.disabled = false; return erreur(er); }
    deja.add(t.id); ajouts++; b.textContent = '✓'; b.classList.add('dedans');
    toast(`🎶 « ${t.titre} » ajoutée.`);
  };
  $('#choix-fini').onclick = () => { fermerModale(); apres?.(); };
  const fermer = $('#modale');
  const obs = new MutationObserver(() => { if (fermer.classList.contains('cache')) { obs.disconnect(); if (ajouts) apres?.(); } });
  obs.observe(fermer, { attributes: true, attributeFilter: ['class'] });
}
async function vuePlaylists() {
  chargement();
  const { data, error } = await sb.from('playlists').select('id, nom, modifie_le, playlist_titres(count)').order('modifie_le', { ascending: false });
  if (error) throw error;
  vue.innerHTML = `
    <h1>🎶 Mes playlists</h1>
    <p class="doux petit">Les chansons de <b>Theway-musique</b> s'ajoutent librement à vos playlists. ${estAbonne() ? 'Vous êtes abonné Premium : vous pouvez aussi ajouter les chansons des autres artistes.' : `Les chansons des autres artistes sont réservées aux abonnés Premium${MODE_PLAY ? '' : ' (<a href="#/abonnement">s\'abonner</a>)'}.`}</p>
    <div style="display:flex;gap:8px;margin:12px 0"><input id="nom-pl" maxlength="60" placeholder="Nom de la nouvelle playlist (ex. Louange du matin)" style="flex:1"><button class="btn petit" id="creer-pl">＋ Créer</button></div>
    <div class="liste liste-simple">${(data || []).map((l) => `<a class="ligne-playlist" href="#/playlist/${l.id}"><span class="pl-ico">🎶</span>
        <span class="pl-nom"><b>${esc(l.nom)}</b><small class="doux">${l.playlist_titres?.[0]?.count || 0} chanson(s)</small></span><span class="pl-etat">›</span></a>`).join('')
      || '<div class="vide"><span class="grand">🎶</span>Aucune playlist pour le moment.<br><span class="petit">Créez-en une, puis ajoutez des chansons depuis leur page avec « ➕ Ajouter à une playlist ».</span></div>'}</div>`;
  $('#creer-pl').onclick = async () => {
    const nom = $('#nom-pl').value.trim(); if (!nom) return toast('Donnez un nom à la playlist.', true);
    const { data: n, error: e } = await sb.from('playlists').insert({ nom }).select('id').single();
    if (e) return erreur(e);
    etat.ouvrirChoixPl = n.id;
    location.hash = '#/playlist/' + n.id;
  };
}
async function vuePlaylist(id) {
  chargement();
  const [{ data: pl, error }, { data: lignes }] = await Promise.all([
    sb.from('playlists').select('*').eq('id', id).maybeSingle(),
    sb.from('playlist_titres').select('titre_id, position, ajoute_le, titres(*, artistes(id, nom_scene))').eq('playlist_id', id).order('position').order('ajoute_le')]);
  if (error) throw error;
  if (!pl) { vue.innerHTML = '<div class="vide"><span class="grand">🎶</span>Playlist introuvable.<br><a href="#/playlists">← Mes playlists</a></div>'; return; }
  const titres = (lignes || []).map((x) => x.titres).filter((t) => t && t.statut === 'publie');
  vue.innerHTML = `
    <p style="margin:0 0 6px"><a href="#/playlists">← Mes playlists</a></p>
    <h1 style="margin:0 0 4px">🎶 ${esc(pl.nom)}</h1>
    <p class="doux petit" style="margin:0 0 12px">${titres.length} chanson${titres.length > 1 ? 's' : ''}</p>
    <button class="btn plein" id="pl-ajouter" style="margin-bottom:10px">＋ Ajouter des chansons</button>
    <div class="boutons" style="margin-bottom:12px">
      <button class="btn petit" id="pl-ecouter" ${titres.length ? '' : 'disabled'}>▶ Lecture normale</button>
      <button class="btn secondaire petit" id="pl-hasard" ${titres.length ? '' : 'disabled'}>🔀 Aléatoire</button>
      <button class="btn secondaire petit" id="pl-renommer">✏ Renommer</button>
      <button class="btn danger petit" id="pl-suppr">🗑</button>
    </div>
    <div id="liste-pl" class="liste">${titres.map((t, i) => ligneTitre(t).replace('<button class="lt-play"', `<span class="pl-ordre"><button class="lien-bouton" data-monter="${i}" ${i ? '' : 'disabled'} aria-label="Monter">▲</button><button class="lien-bouton" data-descendre="${i}" ${i < titres.length - 1 ? '' : 'disabled'} aria-label="Descendre">▼</button><button class="lien-bouton" data-retirer="${t.id}" aria-label="Retirer" style="color:var(--rouge)">✕</button></span><button class="lt-play"`)).join('')
      || '<div class="vide"><span class="grand">🎶</span>Cette playlist est vide.<br><span class="petit">Touchez « ＋ Ajouter des chansons » pour la remplir.</span></div>'}</div>`;
  $('#pl-ajouter').onclick = () => choisirChansonsPlaylist(pl, titres.map((t) => t.id), () => vuePlaylist(id));
  if (etat.ouvrirChoixPl === id) { etat.ouvrirChoixPl = null; $('#pl-ajouter').click(); }
  etat.file = titres;
  brancherLignes($('#liste-pl'));
  $('#liste-pl').addEventListener('click', async (e) => {
    const m = e.target.closest('[data-monter]'), d = e.target.closest('[data-descendre]'), r = e.target.closest('[data-retirer]');
    if (!m && !d && !r) return;
    e.stopPropagation();
    if (r) {
      const { error: er } = await sb.from('playlist_titres').delete().eq('playlist_id', id).eq('titre_id', r.dataset.retirer);
      if (er) return erreur(er); toast('Chanson retirée.'); return vuePlaylist(id);
    }
    const i = Number((m || d).dataset[m ? 'monter' : 'descendre']), j = m ? i - 1 : i + 1;
    const ordre = titres.map((t) => t.id); [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
    await Promise.all(ordre.map((tid, k) => sb.from('playlist_titres').update({ position: k }).eq('playlist_id', id).eq('titre_id', tid)));
    vuePlaylist(id);
  }, true);
  $('#pl-ecouter').onclick = () => { etat.file = titres; jouer(titres[0]); };
  $('#pl-hasard').onclick = () => { etat.file = melanger(titres.slice()); jouer(etat.file[0]); };
  $('#pl-renommer').onclick = () => {
    ouvrirModale(`<h2 style="margin-top:0">✏ Renommer la playlist</h2><input id="pl-nom" maxlength="60" value="${esc(pl.nom)}">
      <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="pl-ok">Enregistrer</button></div>`);
    $('#pl-ok').onclick = async () => {
      const nom = $('#pl-nom').value.trim(); if (!nom) return toast('Donnez un nom.', true);
      const { error: en } = await sb.from('playlists').update({ nom, modifie_le: new Date().toISOString() }).eq('id', id);
      if (en) return erreur(en); fermerModale(); vuePlaylist(id);
    };
  };
  $('#pl-suppr').onclick = () => {
    ouvrirModale(`<h2 style="margin-top:0">🗑 Supprimer « ${esc(pl.nom)} » ?</h2><p>La playlist sera supprimée définitivement. Les chansons, elles, restent dans MongongoWay.</p>
      <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn danger" id="pl-ok-suppr">Supprimer</button></div>`);
    $('#pl-ok-suppr').onclick = async () => {
      const { error: es } = await sb.from('playlists').delete().eq('id', id);
      if (es) return erreur(es); fermerModale(); toast('Playlist supprimée.'); location.hash = '#/playlists';
    };
  };
}

// =========================================================
// DÉPÔT EN AUDIO : CRÉATION D'UNE VIDÉO (pochette + titre + artiste)
// =========================================================
const URL_MEDIABUNNY = 'https://cdn.jsdelivr.net/npm/mediabunny@1.61.3/+esm';
const TAILLE_VIDEO_AUDIO = 960;   // vidéo carrée 960×960, nette sur téléphone comme sur ordinateur

function chargerImage(src) {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Image illisible')); i.src = src; });
}
function texteAjuste(g, texte, largeurMax, taille, poids, police = 'Sora, sans-serif') {
  let t = taille;
  do { g.font = `${poids} ${t}px ${police}`; t -= 2; } while (g.measureText(texte).width > largeurMax && t > 18);
  if (g.measureText(texte).width <= largeurMax) return texte;
  let s = texte;
  while (s.length > 1 && g.measureText(s + '…').width > largeurMax) s = s.slice(0, -1);
  return s + '…';
}
// Dessine l'image de la vidéo : fond flouté, pochette au centre, titre et nom de l'artiste
async function dessinerImageVideo(canvas, { titre, artiste, pochette }) {
  const T = canvas.width, g = canvas.getContext('2d');
  try { await document.fonts?.load('700 40px Sora'); await document.fonts?.load('300 40px Sora'); } catch (_) {}
  let img = null;
  if (pochette) { const u = URL.createObjectURL(pochette); try { img = await chargerImage(u); } catch (_) {} finally { URL.revokeObjectURL(u); } }
  // Fond
  g.fillStyle = '#120e1f'; g.fillRect(0, 0, T, T);
  if (img) {
    g.save(); g.filter = 'blur(38px) brightness(.45)';
    const k = Math.max(T / img.width, T / img.height) * 1.15;
    g.drawImage(img, (T - img.width * k) / 2, (T - img.height * k) / 2, img.width * k, img.height * k);
    g.restore();
  } else {
    const d = g.createRadialGradient(T / 2, T * .38, 20, T / 2, T * .45, T * .75);
    d.addColorStop(0, '#3a2c63'); d.addColorStop(1, '#120e1f');
    g.fillStyle = d; g.fillRect(0, 0, T, T);
  }
  g.fillStyle = 'rgba(18,14,31,.25)'; g.fillRect(0, 0, T, T);
  // Pochette (ou le logo « L'onde » s'il n'y en a pas)
  const c = Math.round(T * .52), x = (T - c) / 2, y = Math.round(T * .11), r = Math.round(T * .03);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 40; g.shadowOffsetY = 14;
  g.beginPath(); g.roundRect ? g.roundRect(x, y, c, c, r) : g.rect(x, y, c, c); g.fillStyle = '#1d1830'; g.fill();
  g.restore();
  g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, y, c, c, r) : g.rect(x, y, c, c); g.clip();
  if (img) {
    const k = Math.max(c / img.width, c / img.height);
    g.drawImage(img, x + (c - img.width * k) / 2, y + (c - img.height * k) / 2, img.width * k, img.height * k);
  } else {
    const fond = g.createLinearGradient(x, y, x + c, y + c); fond.addColorStop(0, '#2b2348'); fond.addColorStop(1, '#4a3a6e');
    g.fillStyle = fond; g.fillRect(x, y, c, c);
    const R = c * .3, cx = x + c / 2, cy = y + c / 2;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = '#e8b04b'; g.fill();
    g.strokeStyle = '#120e1f'; g.lineCap = 'round'; g.lineWidth = R * .16;
    [[-14, 8], [-6, 22], [2, 32], [10, 18], [17, 6]].forEach(([dx, h]) => { g.beginPath(); g.moveTo(cx + dx * R / 29 * 1.0, cy - h * R / 58); g.lineTo(cx + dx * R / 29 * 1.0, cy + h * R / 58); g.stroke(); });
  }
  g.restore();
  // Titre et artiste
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#f3eefc';
  const t1 = texteAjuste(g, titre || 'Sans titre', T * .86, Math.round(T * .058), 700);
  g.fillText(t1, T / 2, y + c + Math.round(T * .11));
  g.fillStyle = '#e8b04b';
  const t2 = texteAjuste(g, artiste || '', T * .8, Math.round(T * .038), 400);
  g.fillText(t2, T / 2, y + c + Math.round(T * .17));
  // Signature
  g.font = `700 ${Math.round(T * .026)}px Sora, sans-serif`;
  g.fillStyle = 'rgba(243,238,252,.75)';
  g.fillText('MongongoWay', T / 2, T - Math.round(T * .045));
}

// Crée une vidéo MP4 (image fixe + son) à partir d'un fichier audio, rapidement, sur le téléphone
async function creerVideoDepuisAudio(son, infos, progres) {
  if (!('VideoEncoder' in window) || !('AudioEncoder' in window)) throw new Error('Ce téléphone ne permet pas de créer la vidéo (navigateur trop ancien).');
  const mb = await import(URL_MEDIABUNNY);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TAILLE_VIDEO_AUDIO;
  await dessinerImageVideo(canvas, infos);
  const codecV = await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: canvas.width, height: canvas.height });
  const codecA = await mb.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: Math.min(2, son.numberOfChannels), sampleRate: son.sampleRate });
  if (!codecV || !codecA) throw new Error('Encodage vidéo indisponible sur ce téléphone.');
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
  const sourceV = new mb.CanvasSource(canvas, { codec: codecV, bitrate: 400_000, keyFrameInterval: 4 });
  const sourceA = new mb.AudioBufferSource({ codec: codecA, bitrate: 128_000 });
  output.addVideoTrack(sourceV, { frameRate: 1 });
  output.addAudioTrack(sourceA);
  await output.start();
  const total = son.duration;
  // Image fixe : une image par seconde suffit
  for (let t = 0; t < total; t += 1) {
    await sourceV.add(t, Math.min(1, total - t));
    if (Math.round(t) % 15 === 0) progres?.(Math.min(0.5, (t / total) * 0.5));
  }
  progres?.(0.55);
  await sourceA.add(son);
  progres?.(0.9);
  sourceV.close(); sourceA.close();
  await output.finalize();
  progres?.(1);
  return { fichier: new File([output.target.buffer], 'clip.mp4', { type: 'video/mp4' }), largeur: canvas.width, hauteur: canvas.height, codecs: codecV + '/' + codecA };
}

// Conversion d'un audio non accepté (WAV, FLAC, OGG…) en fichier léger :
// MP3 d'abord ; si l'encodeur MP3 ne se charge pas, M4A (AAC) avec l'encodeur intégré au navigateur.
async function convertirAudio(fichier, son, progres) {
  try {
    const r = await extraireAudio(fichier, progres, son);
    return { fichier: r.fichier, type: 'audio/mpeg', ext: 'mp3' };
  } catch (e1) {
    console.warn('MP3 impossible, essai en M4A', e1);
    try {
      const mb = await import(URL_MEDIABUNNY);
      const codec = await mb.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: Math.min(2, son.numberOfChannels), sampleRate: son.sampleRate });
      if (!codec) throw new Error('aucun encodeur audio');
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
      const src = new mb.AudioBufferSource({ codec, bitrate: 128_000 });
      output.addAudioTrack(src);
      await output.start();
      progres?.(0.3);
      await src.add(son);
      src.close();
      await output.finalize();
      progres?.(1);
      return { fichier: new Blob([output.target.buffer], { type: 'audio/mp4' }), type: 'audio/mp4', ext: 'm4a' };
    } catch (e2) {
      throw new Error(`Conversion impossible de ce format (${(fichier.name.split('.').pop() || '?').toUpperCase()}). Convertissez-le en MP3 puis réessayez. [${e1?.message || e1} / ${e2?.message || e2}]`);
    }
  }
}

async function decoderAudio(fichier) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try { return await ctx.decodeAudioData(await fichier.arrayBuffer()); }
  catch (_) { throw new Error(`Format illisible par le navigateur (${(fichier.name.split('.').pop() || '?').toUpperCase()}). Utilisez un fichier MP3 ou M4A.`); }
  finally { ctx.close?.(); }
}

// =========================================================
// TÉLÉCHARGEMENTS PROTÉGÉS : gardés DANS l'application, chiffrés
// (pas de fichier dans la galerie ni dans les fichiers du téléphone ;
//  partage uniquement par un lien qui ramène vers MongongoWay)
// =========================================================
function ouvrirCoffre() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('mongongo-coffre', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('cles');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
let cleHorsLigne = null;
async function cleChiffrement() {
  if (cleHorsLigne) return cleHorsLigne;
  const db = await ouvrirCoffre();
  const lire = () => new Promise((ok, ko) => { const q = db.transaction('cles').objectStore('cles').get('hors-ligne'); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  let k = await lire();
  if (!k) {
    // Clé non exportable : elle ne peut pas sortir de l'application
    k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise((ok, ko) => { const tx = db.transaction('cles', 'readwrite'); tx.objectStore('cles').put(k, 'hors-ligne'); tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
  }
  cleHorsLigne = k;
  return k;
}
async function enregistrerHorsLigne(cle, blob, type, meta) {
  const k = await cleChiffrement();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, await blob.arrayBuffer());
  const cache = await caches.open(CACHE_HORS_LIGNE);
  await cache.put(cle, new Response(new Blob([iv, chiffre]), { headers: { 'Content-Type': 'application/octet-stream', 'X-MW-Type': type, 'X-MW-Chiffre': '1' } }));
  if (meta) await cache.put(`/hors-ligne-meta/${meta.id}`, new Response(JSON.stringify({ ...meta, enregistre_le: new Date().toISOString() }), { headers: { 'Content-Type': 'application/json' } }));
}
async function lireHorsLigne(cle) {
  let cache, r;
  try { cache = await caches.open(CACHE_HORS_LIGNE); r = await cache.match(cle); } catch (_) { return null; }
  if (!r) return null;
  if (r.headers.get('X-MW-Chiffre') !== '1') {
    // Ancienne copie non chiffrée (avant la v34) : on la protège au passage
    const b = await r.blob();
    enregistrerHorsLigne(cle, b, b.type || 'application/octet-stream').catch(() => {});
    return b;
  }
  const brut = new Uint8Array(await r.arrayBuffer());
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: brut.slice(0, 12) }, await cleChiffrement(), brut.slice(12));
  return new Blob([clair], { type: r.headers.get('X-MW-Type') || 'application/octet-stream' });
}
async function existeHorsLigne(cle) {
  try { return !!(await (await caches.open(CACHE_HORS_LIGNE)).match(cle)); } catch (_) { return false; }
}
async function retirerHorsLigne(id) {
  const cache = await caches.open(CACHE_HORS_LIGNE);
  await Promise.all([cache.delete(`/hors-ligne/${id}`), cache.delete(`/hors-ligne-video/${id}`), cache.delete(`/hors-ligne-meta/${id}`)]);
}
async function listeHorsLigne() {
  try {
    const cache = await caches.open(CACHE_HORS_LIGNE);
    const cles = (await cache.keys()).map((r) => new URL(r.url).pathname);
    const ids = [...new Set(cles.map((p) => (p.match(/^\/hors-ligne(?:-video)?\/([^/]+)$/) || [])[1]).filter(Boolean))];
    const res = [];
    for (const id of ids) {
      const m = await cache.match(`/hors-ligne-meta/${id}`);
      const meta = m ? await m.json() : { id };
      res.push({ ...meta, id, audio: cles.includes(`/hors-ligne/${id}`), video: cles.includes(`/hors-ligne-video/${id}`) });
    }
    return res.sort((a, b) => String(b.enregistre_le || '').localeCompare(String(a.enregistre_le || '')));
  } catch (_) { return []; }
}

// Partager une chanson : uniquement par un lien vers MongongoWay
async function partagerTitre(t) {
  const lien = `${location.origin}${location.pathname}#/titre/${t.id}`;
  const texte = `Écoutez « ${t.titre} »${t.artistes?.nom_scene || t.artiste ? ' de ' + (t.artistes?.nom_scene || t.artiste) : ''} sur MongongoWay`;
  try {
    if (navigator.share) { await navigator.share({ title: t.titre, text: texte, url: lien }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${texte} : ${lien}`); toast('Lien copié : collez-le dans WhatsApp, SMS…'); }
  catch (_) { ouvrirModale(`<h2 style="margin-top:0">Partager</h2><p class="doux petit">Copiez ce lien :</p><input id="lien-copie" value="${esc(lien)}" readonly>`); $('#lien-copie').onclick = (e) => e.target.select(); }
}

// Empêche « Enregistrer la vidéo sous… » et le menu du lecteur
document.addEventListener('contextmenu', (e) => { if (e.target.closest('video, audio, .clip, .cadre-video')) e.preventDefault(); });


// =========================================================
// LECTEUR
// =========================================================
const audio = $('#audio');

async function urlAudio(t) {
  // 1) Copie hors ligne (titre acheté)
  try {
    const b = await lireHorsLigne(`/hors-ligne/${t.id}`);
    if (b) return URL.createObjectURL(b);
  } catch (_) { /* Cache indisponible */ }
  // 2) Écoute en ligne (lien temporaire) : fichier audio, sinon le son de la vidéo
  const { data, error } = t.audio_path
    ? await sb.storage.from('audio').createSignedUrl(t.audio_path, 60 * 60 * 3)
    : await sb.storage.from('videos').createSignedUrl(t.video_path, 60 * 60 * 3);
  if (error) throw error;
  return data.signedUrl;
}

async function chargerCatalogue() {
  if (etat.catalogue.length) return etat.catalogue;
  const { data } = await sb.from('titres')
    .select('id, titre, genre, album, pochette_path, audio_path, video_path, duree_sec, artistes(id, nom_scene)')
    .eq('statut', 'publie').limit(1000);
  etat.catalogue = data || [];
  return etat.catalogue;
}
// Artiste gratuit : lecture dans l'ordre, clips à la suite et téléchargements libres pour tous
const artisteGratuit = (id) => !!id && !!etat.gratuits?.has(id);
const titreLibre = (t) => estAbonne() || artisteGratuit(t?.artistes?.id || t?.artiste_id);
// Lecture aléatoire : mélange d'une liste, et interrupteur 🔀 dans le lecteur (mémorisé sur l'appareil)
const melanger = (liste) => { const l = [...liste]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
try { etat.aleatoire = localStorage.getItem('mw-aleatoire') === '1'; } catch (_) { etat.aleatoire = false; }
function majModeLecture() {
  const m = $('#lecteur-mode');
  if (!m) return;
  const libre = titreLibre(etat.enCours);
  m.textContent = !libre ? '🔀 Aléatoire' : etat.aleatoire ? '🔀 Aléatoire' : '➜ Dans l\'ordre';
  m.classList.toggle('actif', !libre || etat.aleatoire);
  m.title = libre ? 'Toucher pour passer en lecture ' + (etat.aleatoire ? 'dans l\'ordre' : 'aléatoire') : 'Lecture aléatoire';
}
$('#lecteur-mode')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!titreLibre(etat.enCours)) return toast(MODE_PLAY ? 'La lecture est aléatoire.' : 'La lecture est déjà aléatoire. Abonnez-vous pour choisir l\'ordre.');
  etat.aleatoire = !etat.aleatoire;
  prochain = null;   // le titre suivant déjà préparé ne correspond plus au mode choisi
  try { localStorage.setItem('mw-aleatoire', etat.aleatoire ? '1' : '0'); } catch (_) {}
  majModeLecture();
  toast(etat.aleatoire ? '🔀 Lecture aléatoire activée' : '➜ Lecture dans l\'ordre');
});

async function jouer(t, depuisHistorique = false, urlPrete = null) {
  if (!t?.audio_path && !t?.video_path) return toast('Fichier introuvable.', true);
  // Toujours dans le lecteur du bas, même pour une chanson qui a un clip (le son du clip) :
  // la chanson choisie remplace celle qui jouait. Le clip se regarde depuis la page du titre.
  try {
    if (!depuisHistorique && etat.enCours && etat.enCours.id !== t.id) {
      etat.historique.push(etat.enCours);
      if (etat.historique.length > 50) etat.historique.shift();
    }
    etat.enCours = t;
    afficherLecteur(t);
    etatBouton('charge');
    etat.chargementAudio = true;
    // Lien déjà préparé (chanson suivante) : on enchaîne tout de suite, sans attendre le réseau — indispensable écran éteint
    try { audio.src = urlPrete || await urlAudio(t); await audio.play(); } finally { etat.chargementAudio = false; }
    if (!t.ensId) sb.rpc('compter_ecoute', { p_titre_id: t.id }).then(() => {});
    else sb.rpc('compter_ecoute_enseignement', { p_id: t.ensId }).then(() => {});   // enseignement : écoute comptée par personne
    if ('mediaSession' in navigator) {
      const pochette = urlPochette(t.pochette_path);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.titre,
        artist: t.artistes?.nom_scene || 'MongongoWay',
        album: 'MongongoWay',
        artwork: pochette ? [{ src: pochette, sizes: '512x512' }] : [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }]
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => suivant(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => suivant(-1));
    }
  } catch (e) { erreur(e); etatBouton('pause'); }
  rafraichirLignes();
}
function afficherLecteur(t) {
  document.body.classList.add('avec-lecteur');
  $('#lecteur').classList.remove('cache');
  $('#lecteur-titre').textContent = t.titre;
  majModeLecture();
  $('#lecteur-artiste').textContent = t.artistes?.nom_scene || '';
  const u = urlPochette(t.pochette_path);
  const img = $('#lecteur-pochette');
  if (u) img.src = u; else img.removeAttribute('src');
}
function basculerLecture() {
  if (!audio.src) return;
  audio.paused ? audio.play() : audio.pause();
}
async function suivant(sens) {
  if (sens < 0 && etat.historique.length) return jouer(etat.historique.pop(), true);
  const t = await choisirSuivant(sens);
  if (t) return jouer(t);
}
// Choix du titre suivant (sans le jouer) : liste choisie dans l'ordre / au hasard, ou catalogue au hasard
async function choisirSuivant(sens) {
  if (titreLibre(etat.enCours)) {
    // Abonné (ou artiste gratuit) : la liste choisie (artiste, album…) dans l'ordre
    if (etat.aleatoire && sens > 0 && etat.file.length > 1) {
      // 🔀 au hasard dans la liste choisie, en évitant les titres déjà entendus récemment
      const deja = new Set([etat.enCours?.id, ...etat.historique.slice(-Math.floor(etat.file.length * 0.7)).map((x) => x.id)]);
      const reste = etat.file.filter((x) => !deja.has(x.id) && (x.audio_path || x.video_path));
      const choix = reste.length ? reste : etat.file.filter((x) => x.id !== etat.enCours?.id);
      if (choix.length) return choix[Math.floor(Math.random() * choix.length)];
    }
    const i = etat.file.findIndex((x) => x.id === etat.enCours?.id);
    return etat.file[i + sens] || null;
  }
  // Sans abonnement : lecture aléatoire dans tout le catalogue
  const cat = (await chargerCatalogue()).filter((x) => x.id !== etat.enCours?.id && (x.audio_path || x.video_path));
  return cat.length ? cat[Math.floor(Math.random() * cat.length)] : null;
}
// Écran éteint, le téléphone endort l'application dès que le son s'arrête : on prépare donc la chanson suivante
// (choix + lien d'écoute) pendant que la chanson actuelle joue, pour l'enchaîner à l'instant même où elle finit.
let prochain = null, preparation = null;
function preparerSuivant() {
  const actuel = etat.enCours?.id;
  if (!actuel) return null;
  if (prochain && prochain.apres === actuel) return Promise.resolve(prochain);
  if (preparation && preparation.apres === actuel) return preparation.promesse;
  const promesse = (async () => {
    try {
      const t = await choisirSuivant(1);
      if (!t || etat.enCours?.id !== actuel) return null;
      const url = await urlAudio(t);
      if (etat.enCours?.id !== actuel) return null;
      return (prochain = { apres: actuel, t, url });
    } catch (_) { return null; } finally { if (preparation?.apres === actuel) preparation = null; }
  })();
  preparation = { apres: actuel, promesse };
  return promesse;
}
audio.addEventListener('timeupdate', () => {
  if (audio.duration && audio.currentTime > 1 && !(prochain && prochain.apres === etat.enCours?.id)) preparerSuivant();
});
async function enchainer() {
  const actuel = etat.enCours?.id;
  const p = (prochain && prochain.apres === actuel) ? prochain : (preparation && preparation.apres === actuel ? await preparation.promesse : null);
  prochain = null;
  if (p && p.apres === etat.enCours?.id) return jouer(p.t, false, p.url);
  if (etat.enCours?.id === actuel) suivant(1);
}
function rafraichirLignes() {
  $$('.ligne-titre').forEach((l) => {
    const actif = l.dataset.id === etat.enCours?.id;
    l.classList.toggle('en-cours', actif);
    const b = $('[data-jouer]', l);
    if (b) b.textContent = actif && !audio.paused ? '❚❚' : '▶';
  });
  const bd = $('#btn-ecouter'), cp = $('#clip');
  if (bd) bd.textContent = ((cp && cp.src && !cp.paused) || (bd.dataset.id === etat.enCours?.id && !audio.paused)) ? '❚❚ Pause' : '▶ Écouter';
}
$('#lecteur-bouton').onclick = basculerLecture;
// ✕ : arrêter la chanson et enlever le bandeau du bas
function fermerLecteur() {
  audio.pause();
  audio.removeAttribute('src'); try { audio.load(); } catch (_) {}
  etat.enCours = null;
  document.body.classList.remove('avec-lecteur', 'en-lecture');
  $('#lecteur').classList.add('cache');
  $('#lecteur-barre').value = 0; majTemps();
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (_) {} }
  rafraichirLignes();
}
$('#lecteur-fermer')?.addEventListener('click', fermerLecteur);
$('#lecteur-titre').onclick = () => etat.enCours && (location.hash = `#/titre/${etat.enCours.id}`);
audio.addEventListener('play', () => { $$('video').forEach((v) => { if (!v.paused) v.pause(); }); etatBouton('lecture'); rafraichirLignes(); document.body.classList.add('en-lecture'); });

// En quittant la page d'un titre pendant le clip : la chanson continue dans le lecteur du bas (avec ❚❚ Pause), au même endroit
function confierClipAuLecteur() {
  const c = etat.clipPage; etat.clipPage = null;
  if (!c?.v || c.v.paused || !c.v.src || c.v.ended) return;
  const pos = c.v.currentTime, src = c.v.currentSrc || c.v.src, t = c.t;
  c.v.pause();
  if (etat.enCours && etat.enCours.id !== t.id) { etat.historique.push(etat.enCours); if (etat.historique.length > 50) etat.historique.shift(); }
  etat.enCours = t;
  afficherLecteur(t);
  audio.src = src;
  audio.addEventListener('loadedmetadata', () => { try { audio.currentTime = pos; } catch (_) {} }, { once: true });
  audio.play().catch(() => { etatBouton('pause'); });
  if ('mediaSession' in navigator) {
    const pochette = urlPochette(t.pochette_path);
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.titre, artist: t.artistes?.nom_scene || 'MongongoWay', album: 'MongongoWay', artwork: pochette ? [{ src: pochette, sizes: '512x512' }] : [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] }); } catch (_) {}
  }
}
audio.addEventListener('pause', () => { etatBouton('pause'); rafraichirLignes(); document.body.classList.remove('en-lecture'); });
audio.addEventListener('ended', enchainer);
// Lecteur du bas : temps écoulé / durée, barre remplie, état clair (lecture, pause, chargement)
const minSec = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
function majTemps() {
  const d = isFinite(audio.duration) ? audio.duration : 0, p = audio.currentTime || 0, pct = d ? (p / d) * 100 : 0;
  const b = $('#lecteur-barre'); if (!b) return;
  if (!b.dataset.glisse) b.value = pct;
  b.style.setProperty('--pct', (b.dataset.glisse ? b.value : pct) + '%');
  $('#lecteur-pos').textContent = minSec(b.dataset.glisse && d ? (b.value / 100) * d : p);
  $('#lecteur-duree').textContent = d ? minSec(d) : '--:--';
}
function etatBouton(e) {
  const b = $('#lecteur-bouton'); if (!b) return;
  b.dataset.etat = e;
  b.innerHTML = e === 'lecture' ? '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    : e === 'charge' ? '<span class="lecteur-rond"></span>' : '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>';
  b.setAttribute('aria-label', e === 'lecture' ? 'Pause' : 'Lecture');
  const t = $('#lecteur-etat');
  if (t) { t.textContent = e === 'lecture' ? '● En lecture' : e === 'charge' ? 'Chargement…' : '❚❚ En pause'; t.className = 'lecteur-etat ' + e; }
}
etatBouton('pause');
audio.addEventListener('timeupdate', majTemps);
audio.addEventListener('loadedmetadata', majTemps);
audio.addEventListener('durationchange', majTemps);
audio.addEventListener('waiting', () => { if (!audio.paused) etatBouton('charge'); });
audio.addEventListener('playing', () => etatBouton('lecture'));
$('#lecteur-prec')?.addEventListener('click', () => { if (audio.currentTime > 5) audio.currentTime = 0; else suivant(-1); });
$('#lecteur-suiv')?.addEventListener('click', () => suivant(1));
// ---------- Écoute en arrière-plan : écran éteint ou autre application ouverte ----------
// Commandes sur l'écran de verrouillage et dans la barre de notifications (lecture, pause, avancer, suivant…)
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const action = (nom, f) => { try { ms.setActionHandler(nom, f); } catch (_) {} };
  action('play', () => audio.play());
  action('pause', () => audio.pause());
  action('stop', () => audio.pause());
  action('seekbackward', (d) => { audio.currentTime = Math.max(0, audio.currentTime - (d.seekOffset || 10)); });
  action('seekforward', (d) => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + (d.seekOffset || 10)); });
  action('seekto', (d) => { if (d.fastSeek && audio.fastSeek) audio.fastSeek(d.seekTime); else audio.currentTime = d.seekTime; });
  action('nexttrack', () => suivant(1));
  action('previoustrack', () => suivant(-1));
  const position = () => { try { if (audio.duration && isFinite(audio.duration)) ms.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate || 1 }); } catch (_) {} };
  audio.addEventListener('play', () => { ms.playbackState = 'playing'; position(); });
  audio.addEventListener('pause', () => { ms.playbackState = 'paused'; position(); });
  audio.addEventListener('loadedmetadata', position);
  audio.addEventListener('seeked', position);
}
$('#lecteur-barre').addEventListener('input', (e) => { e.target.dataset.glisse = '1'; majTemps(); });
$('#lecteur-barre').addEventListener('change', (e) => {
  delete e.target.dataset.glisse;
  if (audio.duration) audio.currentTime = (e.target.value / 100) * audio.duration;
  majTemps();
});

// =========================================================
// DÉTAIL D'UN TITRE
// =========================================================
async function vueTitre(id) {
  chargement();
  const uid = etat.session.user.id;
  const [{ data: t, error }, { count: nbLikes }, { data: monLike }, { data: achat }, { data: coms }] = await Promise.all([
    sb.from('titres').select('*, artistes(id, nom_scene, type, biographie)').eq('id', id).maybeSingle(),
    sb.from('likes').select('*', { count: 'exact', head: true }).eq('titre_id', id),
    sb.from('likes').select('titre_id').eq('titre_id', id).eq('profil_id', uid).maybeSingle(),
    sb.from('achats').select('format').eq('titre_id', id).eq('profil_id', uid),
    sb.from('commentaires').select('id, contenu, cree_le, profil_id, profils(nom_complet)').eq('titre_id', id).order('cree_le', { ascending: false }).limit(100)
  ]);
  if (error) throw error;
  if (!t) { vue.innerHTML = `<div class="vide"><span class="grand">♪</span>Ce titre n'existe pas ou n'est plus disponible.</div>`; return; }
  if (!etat.file.some((x) => x.id === t.id)) etat.file = [t];

  const achete = { audio: false, video: false };
  (achat || []).forEach((a) => { achete[a.format || 'audio'] = true; });
  const cleHL = { audio: `/hors-ligne/${t.id}`, video: `/hors-ligne-video/${t.id}` };
  const hors = { audio: false, video: false };
  hors.audio = await existeHorsLigne(cleHL.audio);
  hors.video = await existeHorsLigne(cleHL.video);
  const formats = t.video_path ? ['audio', 'video'] : ['audio'];

  const enCours = etat.enCours?.id === t.id && !audio.paused;
  vue.innerHTML = `
    <div class="detail-tete">
      ${t.video_path ? `<div class="clip" style="--ratio:${t.video_largeur && t.video_hauteur ? (t.video_largeur / t.video_hauteur).toFixed(4) : '1.7778'}"><video id="clip" controls controlslist="nodownload noplaybackrate" disablepictureinpicture playsinline preload="none" ${t.pochette_path ? `poster="${esc(urlPochette(t.pochette_path))}"` : ''}></video><button class="clip-lancer" id="clip-lancer">▶ Regarder le clip</button></div>` : imgPochette(t.pochette_path)}
      <h1>${esc(t.titre)}</h1>
      <div class="doux"><a href="#/a/${t.artistes?.id}">${esc(t.artistes?.nom_scene || '')}</a>${t.album ? ' · ' + esc(t.album) : ''}${t.genre ? ' · ' + esc(t.genre) : ''}</div>
      ${t.statut !== 'publie' ? `<div style="margin-top:8px"><span class="badge ${t.statut}">${STATUTS_TITRE[t.statut]}</span></div>` : ''}
      <div class="actions">
        <button class="btn" id="btn-ecouter" data-id="${t.id}">${enCours ? '❚❚ Pause' : '▶ Écouter'}</button>
        <button class="btn secondaire" id="btn-like">${monLike ? '<span class="aime">♥</span>' : '♡'} <span id="nb-likes">${nbLikes || 0}</span></button>
        ${t.statut === 'publie' ? '<button class="btn secondaire" id="btn-partager" title="Partager le lien">↗ Partager</button>' : ''}
      </div>
      ${t.statut === 'publie' ? '<div class="actions" style="margin-top:0"><button class="btn secondaire" id="btn-ajout-playlist">➕ Ajouter à une playlist</button></div>' : ''}
      ${t.statut === 'publie' ? `<div class="actions" style="margin-top:0"><button class="btn secondaire" id="btn-telecharger">⤓ Télécharger${formats.every((f) => hors[f]) ? ' · ✓ hors ligne' : ''}</button></div>` : ''}
      ${estAdmin() || (etat.artiste?.id && t.artiste_id === etat.artiste.id) ? '<div class="actions" style="margin-top:0"><button class="btn secondaire petit" id="btn-renommer">✏ Renommer</button></div>' : ''}
      ${estAdmin() ? '<div class="actions" style="margin-top:0"><button class="btn danger petit" id="btn-supprimer-titre">🗑 Supprimer la chanson</button></div>' : ''}
      ${estAdmin() && t.video_path ? `<div class="actions" style="margin-top:0"><button class="btn secondaire petit" id="btn-remplacer">⟳ Remplacer la vidéo</button><input type="file" id="fichier-remplacer" accept="video/mp4,video/webm,video/quicktime,video/3gpp,.mp4,.mov,.webm,.3gp" class="cache"></div>` : ''}
      <div class="stats"><span>${(t.nb_ecoutes || 0).toLocaleString('fr-FR')} lecture${(t.nb_ecoutes || 0) > 1 ? 's' : ''}</span><span>${(t.nb_auditeurs || 0).toLocaleString('fr-FR')} auditeur${(t.nb_auditeurs || 0) > 1 ? 's' : ''}</span>${t.duree_sec ? `<span>${duree(t.duree_sec)}</span>` : ''}${t.publie_le ? `<span>${dateCourte(t.publie_le)}</span>` : ''}</div>
    </div>

    ${t.paroles ? `<h2>Paroles</h2><div class="paroles">${esc(t.paroles)}</div>` : ''}

    ${t.statut === 'publie' ? `
    <h2>Commentaires <span class="doux petit">(${coms?.length || 0})</span></h2>
    <form class="form-commentaire" id="form-com">
      <textarea id="com" class="zone-ecrire" rows="1" maxlength="1000" placeholder="Un mot pour l'artiste…" required></textarea>
      <button class="btn petit" type="submit">Envoyer</button>
    </form>
    <div id="coms">${(coms || []).map(commentaireHtml).join('') || '<p class="doux petit">Soyez le premier à commenter.</p>'}</div>` : ''}`;

  // Écouter : un seul lecteur. Si la chanson a un clip, le bouton commande le clip de la page (pas de 2e lecture).
  const clipV = $('#clip');
  $('#btn-ecouter').onclick = () => {
    if (!clipV) return etat.enCours?.id === t.id ? basculerLecture() : jouer(t);
    if (etat.enCours?.id === t.id && !audio.paused) return audio.pause();   // la chanson joue dans le lecteur du bas
    if (clipV.src) { if (clipV.paused) clipV.play().catch(() => {}); else clipV.pause(); return; }
    $('#clip-lancer')?.click();
  };
  if (clipV) {
    etat.clipPage = { t, v: clipV };
    clipV.addEventListener('play', () => { if (!audio.paused) audio.pause(); rafraichirLignes(); });
    clipV.addEventListener('pause', rafraichirLignes);
  }
  $('#btn-partager')?.addEventListener('click', () => partagerTitre(t));

  // Administrateur : remplacer le fichier vidéo sans toucher au reste (lectures, auditeurs, pochette, paroles…)
  $('#btn-renommer')?.addEventListener('click', () => renommerTitre(t, () => vueTitre(t.id)));
  $('#btn-ajout-playlist')?.addEventListener('click', () => ajouterAPlaylist(t));
  $('#btn-supprimer-titre')?.addEventListener('click', () => supprimerChanson(t, () => {
    if (history.length > 1) history.back(); else location.hash = '#/musique';
  }));
  $('#btn-remplacer')?.addEventListener('click', () => $('#fichier-remplacer').click());
  $('#fichier-remplacer')?.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) return toast('Vidéo trop lourde (50 Mo max.).', true);
    const info = await lireInfosVideo(f);
    ouvrirModale(`
      <h2 style="margin-top:0">Remplacer la vidéo</h2>
      <p>« ${esc(t.titre)} » · nouvelle vidéo : <b>${(f.size / 1048576).toFixed(1).replace('.', ',')} Mo</b> · ${info.largeur}×${info.hauteur} · ${duree(info.duree)}</p>
      <p class="doux petit">Envoyée telle quelle, sans compression ni perte de qualité. Restent inchangés : titre, pochette, paroles, prix, ${t.nb_ecoutes || 0} lectures, ${t.nb_auditeurs || 0} auditeurs, commentaires et j'aime.</p>
      <div class="progression" id="prog-remp"><div></div></div>
      <p class="doux petit" id="etat-remp" style="text-align:center">Prêt.</p>
      <button class="btn plein" id="ok-remp">Remplacer</button>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#ok-remp').onclick = async () => {
      const b = $('#ok-remp'); b.disabled = true;
      const avancer = (x, msg) => { $('#prog-remp').firstElementChild.style.width = Math.round(x * 100) + '%'; $('#etat-remp').textContent = msg; };
      let verrou = null;
      try { verrou = await navigator.wakeLock?.request('screen'); } catch (_) {}
      try {
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase();
        const type = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp' }[ext] || f.type || 'video/mp4';
        const nouveau = `${etat.session.user.id}/${Date.now()}.${ext}`;
        await envoyerFichier('videos', nouveau, f, type, (x, detail) => { if (x !== null) avancer(x * 0.95, `Envoi… ${Math.round(x * 100)} %${detail ? ' · ' + detail : ''}`); });
        avancer(0.97, 'Mise à jour du titre…');
        const maj = { video_path: nouveau, video_largeur: info.largeur || null, video_hauteur: info.hauteur || null };
        if (info.duree) maj.duree_sec = Math.round(info.duree);
        const { error } = await sb.from('titres').update(maj).eq('id', t.id);
        if (error) { await sb.storage.from('videos').remove([nouveau]); throw error; }
        await sb.storage.from('videos').remove([t.video_path]); // l'ancien fichier
        avancer(1, '✓ Vidéo remplacée.');
        toast('Vidéo remplacée. Lectures, auditeurs et pochette conservés.');
        setTimeout(() => { fermerModale(); vueTitre(t.id); }, 1000);
      } catch (err) {
        erreur(err); b.disabled = false; b.textContent = 'Réessayer';
        avancer(0, 'Échec : ' + (err?.message || err));
      }
      try { verrou?.release(); } catch (_) {}
    };
  });

  let aime = !!monLike, nb = nbLikes || 0;
  $('#btn-like').onclick = async () => {
    const b = $('#btn-like'); b.disabled = true;
    const r = aime
      ? await sb.from('likes').delete().eq('titre_id', t.id).eq('profil_id', uid)
      : await sb.from('likes').insert({ titre_id: t.id, profil_id: uid });
    b.disabled = false;
    if (r.error) return erreur(r.error);
    aime = !aime; nb += aime ? 1 : -1;
    b.innerHTML = `${aime ? '<span class="aime">♥</span>' : '♡'} <span id="nb-likes">${nb}</span>`;
  };

  // Clip vidéo : lecture gratuite en ligne (ou copie hors ligne si achetée)
  $('#clip-lancer')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.textContent = 'Chargement…';
    try {
      const v = $('#clip');
      let src = null;
      try { const b = await lireHorsLigne(cleHL.video); if (b) src = URL.createObjectURL(b); } catch (_) {}
      if (!src) {
        const { data, error } = await sb.storage.from('videos').createSignedUrl(t.video_path, 60 * 60 * 3);
        if (error) throw error;
        src = data.signedUrl;
      }
      // Si la même chanson jouait dans le lecteur du bas, le clip reprend au même endroit
      const reprise = etat.enCours?.id === t.id && audio.src && audio.currentTime > 1 ? audio.currentTime : 0;
      audio.pause();
      adapterVideo(v);
      v.src = src; b.remove();
      if (reprise) v.addEventListener('loadedmetadata', () => { try { v.currentTime = reprise; } catch (_) {} }, { once: true });
      v.onended = () => {
        if (!titreLibre(t)) return toast('Abonnez-vous pour enchaîner les clips automatiquement.');
        const clips = etat.file.filter((x) => x.video_path);
        const i = clips.findIndex((x) => x.id === t.id);
        if (clips[i + 1]) regarderClips(clips, i + 1);
      };
      await v.play();
      sb.rpc('compter_ecoute', { p_titre_id: t.id }).then(() => {});
    } catch (err) { erreur(err); b.textContent = '▶ Regarder le clip'; }
  });

  // Télécharger : choix Audio (tiré de la vidéo) ou Vidéo
  $('#btn-telecharger')?.addEventListener('click', () => {
    const ligne = (f) => {
      const nom = f === 'audio' ? 'Audio (MP3)' : 'Vidéo (MP4)';
      const prix = f === 'audio' ? t.prix_telechargement : t.prix_video;
      const etatF = hors[f] ? '✓ Déjà dans l\'application' : achete[f] ? 'Déjà acheté' : artisteGratuit(t.artistes?.id || t.artiste_id) ? 'Gratuit' : estAbonne() ? 'Inclus dans votre abonnement' : montant(prix, t.devise);
      const note = f === 'audio' && !t.audio_path ? 'Le son est tiré de la vidéo sur votre téléphone' : f === 'audio' ? 'Le son seul, plus léger' : 'Le clip complet';
      return `<button class="carte" data-format="${f}" style="width:100%;text-align:left;cursor:pointer;color:var(--texte);font:inherit;display:flex;align-items:center;gap:12px">
        <span style="font-size:24px">${f === 'audio' ? '♪' : '▶'}</span>
        <span style="flex:1"><b>${nom}</b><br><span class="doux petit">${note}</span></span>
        <b style="color:var(--or)">${etatF}</b></button>`;
    };
    ouvrirModale(`
      <h2 style="margin-top:0">Télécharger « ${esc(t.titre)} »</h2>
      <p class="doux petit">Choisissez le format. La chanson reste <b>dans l'application</b> (espace « Mes téléchargements ») pour l'écouter sans internet. Elle n'est pas copiée dans le téléphone : pour la faire découvrir, partagez son lien.</p>
      ${formats.map(ligne).join('')}
      <div class="progression cache" id="prog-tel"><div></div></div>
      <p class="doux petit cache" id="etat-tel" style="text-align:center"></p>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
    $$('#modale [data-format]').forEach((b) => b.onclick = async () => {
      const f = b.dataset.format;
      if (hors[f]) return toast(f === 'audio' ? 'L\'audio est déjà dans vos téléchargements.' : 'La vidéo est déjà dans vos téléchargements.');
      if (!achete[f] && !titreLibre(t)) { fermerModale(); return modalePaiement(t, 'telechargement', f); }
      $$('#modale [data-format]').forEach((x) => x.disabled = true);
      const prog = $('#prog-tel'), info = $('#etat-tel');
      prog.classList.remove('cache'); info.classList.remove('cache');
      const avancer = (x, msg) => { prog.firstElementChild.style.width = Math.round(x * 100) + '%'; info.textContent = msg; };
      let verrou = null;
      try { verrou = await navigator.wakeLock?.request('screen'); } catch (_) {}
      try {
        let fichier, typeF;
        if (f === 'audio' && t.audio_path) {
          avancer(0.2, 'Téléchargement de l\'audio…');
          const { data, error } = await sb.storage.from('audio').download(t.audio_path);
          if (error) throw error;
          fichier = data; typeF = data.type || 'audio/mpeg';
        } else {
          avancer(0.05, 'Téléchargement de la vidéo…');
          const { data, error } = await sb.storage.from('videos').download(t.video_path);
          if (error) throw error;
          if (f === 'video') { fichier = data; typeF = data.type || 'video/mp4'; }
          else {
            avancer(0.5, 'Extraction de l\'audio…');
            const r = await extraireAudio(data, (x) => avancer(0.5 + x * 0.45, `Extraction de l'audio… ${Math.round(x * 100)} %`));
            fichier = r.fichier; typeF = 'audio/mpeg';
          }
        }
        avancer(0.97, 'Protection du fichier dans l\'application…');
        await enregistrerHorsLigne(cleHL[f], fichier, typeF, {
          id: t.id, titre: t.titre, artiste: t.artistes?.nom_scene || '', pochette_path: t.pochette_path || null,
          duree_sec: t.duree_sec || null, video_largeur: t.video_largeur || null, video_hauteur: t.video_hauteur || null
        });
        hors[f] = true;
        avancer(1, f === 'audio' ? '✓ Audio gardé dans l\'application : écoutez-le sans internet.' : '✓ Vidéo gardée dans l\'application : regardez-la sans internet.');
        toast(info.textContent);
        setTimeout(() => { fermerModale(); vueTitre(t.id); }, 1200);
      } catch (err) {
        erreur(err);
        avancer(0, 'Échec : ' + (err?.message || err) + ' Réessayez avec une bonne connexion.');
        $$('#modale [data-format]').forEach((x) => x.disabled = false);
      }
      try { verrou?.release(); } catch (_) {}
    });
  });

  $('#form-com')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const contenu = $('#com').value.trim();
    if (!contenu) return;
    const { data, error } = await sb.from('commentaires')
      .insert({ titre_id: t.id, profil_id: uid, contenu })
      .select('id, contenu, cree_le, profil_id, profils(nom_complet)').single();
    if (error) return erreur(error);
    $('#com').value = '';
    const zone = $('#coms');
    if (zone.querySelector('p.doux')) zone.innerHTML = '';
    zone.insertAdjacentHTML('afterbegin', commentaireHtml(data));
  });
  $('#coms')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-suppr]');
    if (!b) return;
    const { error } = await sb.from('commentaires').delete().eq('id', b.dataset.suppr);
    if (error) return erreur(error);
    b.closest('.commentaire').remove();
  });
}

function commentaireHtml(c) {
  const peutSuppr = c.profil_id === etat.session.user.id || estAdmin();
  return `
    <div class="commentaire">
      <a class="auteur" href="#/membre/${c.profil_id}">${esc(c.profils?.nom_complet || 'Membre')}</a><span class="date">${dateCourte(c.cree_le)}</span>
      ${peutSuppr ? `<button class="lien-bouton petit" style="float:right;color:var(--doux)" data-suppr="${c.id}">Supprimer</button>` : ''}
      <p>${esc(c.contenu)}</p>
    </div>`;
}

// Paiement Mobile Money en mode manuel : le membre envoie une demande, l'administrateur l'appelle,
// encaisse, puis confirme dans Admin → Paiements (le billet, le titre ou l'abonnement s'active alors).
const NOTE_PAIEMENT = '<p class="note-paiement">📞 Après l\'envoi, l\'administrateur vous appelle au numéro indiqué pour encaisser par Mobile Money. Dès réception, c\'est activé et vous recevez une notification.</p>';
async function demanderPaiement(params, bouton, telSel = '#tel-paie') {
  const tel = normaliserTel($(telSel)?.value || '');
  if (!telValide(tel)) { toast('Numéro Mobile Money invalide.', true); return false; }
  if (bouton) bouton.disabled = true;
  const { error } = await sb.rpc('demander_paiement', { p_operateur: $('input[name=op]:checked')?.value || 'mpesa', p_telephone: tel, ...params });
  if (bouton) bouton.disabled = false;
  if (error) { erreur(error); return false; }
  fermerModale();
  toast('✓ Demande envoyée. L\'administrateur vous appellera pour le paiement. Suivi : Profil → Mes paiements.');
  return true;
}
function modalePaiement(t, type = 'telechargement', format = 'audio') {
  if (MODE_PLAY) return achatIndisponible();
  const prix = type === 'depot' ? etat.tarifs.frais_depot_titre
    : { montant: format === 'video' ? t.prix_video : t.prix_telechargement, devise: t.devise };
  ouvrirModale(`
    <h2 style="margin-top:0">${type === 'depot' ? 'Frais de dépôt' : type === 'abonnement' ? 'S\'abonner' : (format === 'video' ? 'Télécharger la vidéo' : 'Télécharger l\'audio')}</h2>
    <p class="doux">${esc(t.titre)} — <b style="color:var(--texte)">${montant(prix?.montant, prix?.devise)}</b></p>
    <label>Payer avec</label>
    <div class="operateurs">
      <label><input type="radio" name="op" value="mpesa" checked><span>M-Pesa</span></label>
      <label><input type="radio" name="op" value="orange_money"><span>Orange Money</span></label>
      <label><input type="radio" name="op" value="airtel_money"><span>Airtel Money</span></label>
    </div>
    <label for="tel-paie">Numéro Mobile Money</label>
    <input id="tel-paie" type="tel" inputmode="tel" value="${esc((etat.profil?.telephone || '').replace('+243', '0'))}">
    ${NOTE_PAIEMENT}
    <button class="btn plein" id="payer">Demander à payer ${montant(prix?.montant, prix?.devise)}</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#payer').onclick = () => {
    if (type === 'abonnement') return demanderPaiement({ p_type: 'abonnement', p_formule: t.formule }, $('#payer'));
    if (type === 'telechargement') return demanderPaiement({ p_type: 'telechargement', p_titre: t.id, p_format: format }, $('#payer'));
    toast('Ce paiement passe par l\'administrateur : contactez-le.'); fermerModale();
  };
}

// =========================================================
// ESPACE ARTISTE
// =========================================================
async function vueArtiste() {
  chargement();
  await chargerProfil();
  const a = etat.artiste;

  if (!a) {
    vue.innerHTML = `
      <h1>Devenir artiste</h1>
      <p class="doux">Chantre, groupe ou chorale de Theway RDC ? Créez votre fiche pour déposer vos chants. L'administrateur la validera.</p>
      <form id="form-artiste">
        <label for="scene">Nom d'artiste / de groupe</label>
        <input id="scene" required maxlength="80" placeholder="Ex. Chorale Les Élus">
        <label for="type">Vous êtes</label>
        <select id="type"><option value="solo">Artiste solo</option><option value="groupe">Groupe</option><option value="chorale">Chorale</option></select>
        <label for="bio">Présentation (facultatif)</label>
        <textarea id="bio" maxlength="1000" placeholder="Votre parcours, votre ministère…"></textarea>
        <button class="btn plein" type="submit">Envoyer ma demande</button>
      </form>`;
    $('#form-artiste').onsubmit = async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      const { error } = await sb.from('artistes').insert({
        profil_id: etat.session.user.id,
        nom_scene: $('#scene').value.trim(),
        type: $('#type').value,
        biographie: $('#bio').value.trim() || null
      });
      if (error) { e.submitter.disabled = false; return erreur(error); }
      toast('Demande envoyée à l\'administrateur.');
      vueArtiste();
    };
    return;
  }

  if (a.statut !== 'valide') {
    vue.innerHTML = `
      <h1>${esc(a.nom_scene)}</h1>
      <div class="carte">
        <span class="badge ${a.statut}">${STATUTS_ARTISTE[a.statut]}</span>
        <p>${a.statut === 'en_attente'
          ? 'Votre demande a bien été reçue. Dès que l\'administrateur l\'aura validée, vous pourrez déposer vos chants.'
          : 'Votre fiche artiste n\'est pas active. Contactez l\'administrateur.'}</p>
      </div>`;
    return;
  }

  const { data: titres, error } = await sb.from('titres')
    .select('*, artistes(nom_scene)').eq('artiste_id', a.id).order('cree_le', { ascending: false });
  if (error) throw error;
  const tot = (k) => titres.reduce((s, t) => s + Number(t[k] || 0), 0);
  const { data: soutiensRecus } = await sb.from('soutiens')
    .select('montant, montant_artiste, devise, message, cree_le, profils(nom_complet)')
    .eq('artiste_id', a.id).order('cree_le', { ascending: false }).limit(50);
  const sr = soutiensRecus || [];
  const totalSoutien = sr.reduce((s, x) => s + Number(x.montant_artiste || 0), 0);

  vue.innerHTML = `
    <h1>${esc(a.nom_scene)} <span class="badge valide" style="vertical-align:middle">Validé</span></h1>
    <div class="chiffres">
      <div class="chiffre"><b>${titres.filter((t) => t.statut === 'publie').length}</b><span>titres publiés</span></div>
      <div class="chiffre"><b>${tot('nb_ecoutes').toLocaleString('fr-FR')}</b><span>écoutes</span></div>
      <div class="chiffre"><b>${tot('nb_telechargements').toLocaleString('fr-FR')}</b><span>téléchargements</span></div>
    </div>
    <label class="carte interrupteur-masque"><input type="checkbox" id="chk-masque" ${a.masque ? 'checked' : ''}>
      <span><b>🙈 Masquer mes chansons au public</b><br><span class="doux petit">${a.masque ? 'Vos chansons et votre page artiste sont cachées : seuls vous et l\'administrateur les voyez.' : 'Vos chansons publiées sont visibles par tous les membres.'}</span></span></label>
    <a class="btn plein" href="#/deposer" style="margin-top:0">＋ Déposer un nouveau titre</a>
    ${a.enseignements ? `<a class="btn secondaire plein" href="#/enseignements/${a.id}" style="margin-top:10px">🎓 Mon espace « Enseignement audio »</a>` : ''}
    <div id="stats-ecoutes"></div>
    <h2>Soutiens reçus <span class="doux petit">(${sr.length})</span></h2>
    <div class="carte">
      <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="doux">Votre part reçue</span><b style="color:var(--or);font-size:22px">${montant(totalSoutien)}</b></div>
      ${sr.slice(0, 5).map((x) => `
        <div class="commentaire"><span class="auteur">${esc(x.profils?.nom_complet || 'Un fidèle')}</span><span class="date">${dateCourte(x.cree_le)} · ${montant(x.montant_artiste, x.devise)} pour vous</span>${x.message ? `<p>« ${esc(x.message)} »</p>` : ''}</div>`).join('') || '<p class="doux petit" style="margin:8px 0 0">Aucun soutien reçu pour le moment. Les croyants peuvent vous soutenir depuis Musique → Soutien.</p>'}
    </div>
    <h2>Mes titres</h2>
    <button class="btn plein cache" id="envoyer-tous" style="margin-bottom:12px"></button>
    <div id="mes-titres">${titres.length ? titres.map(carteMonTitre).join('') : '<div class="vide">Vous n\'avez encore déposé aucun titre.</div>'}</div>`;
  if (a.statut === 'valide') statsEcoutesArtiste($('#stats-ecoutes'));

  $('#chk-masque').onchange = async (e) => {
    const masque = e.target.checked;
    if (masque && !confirm('Masquer toutes vos chansons au public ? Seuls vous et l\'administrateur pourrez les voir et les écouter.')) { e.target.checked = false; return; }
    e.target.disabled = true;
    const { error: em } = await sb.from('artistes').update({ masque }).eq('id', a.id);
    e.target.disabled = false;
    if (em) { e.target.checked = !masque; return erreur(em); }
    etat.artiste = { ...etat.artiste, masque }; etat.catalogue = [];
    toast(masque ? '🙈 Vos chansons sont masquées au public.' : '✓ Vos chansons sont de nouveau visibles par tous.');
    vueArtiste();
  };
  $('#mes-titres').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-action]');
    if (!b) return;
    const t = titres.find((x) => x.id === b.dataset.id);
    if (b.dataset.action === 'ecouter') { etat.file = titres; return jouer(t); }
    if (b.dataset.action === 'renommer') return renommerTitre(t, () => { b.closest('.carte').outerHTML = carteMonTitre(t); });
    if (b.dataset.action === 'envoyer') {
      b.disabled = true;
      const { error } = await sb.from('titres').update({ statut: 'en_attente_paiement' }).eq('id', t.id);
      if (error) { b.disabled = false; return erreur(error); }
      toast(`« ${t.titre} » envoyé à l'administrateur pour validation.`);
      // On reste à la même place : seule la carte de ce titre est mise à jour
      t.statut = 'en_attente_paiement';
      b.closest('.carte').outerHTML = carteMonTitre(t);
      majEnvoiGroupe();
      return;
    }
    if (b.dataset.action === 'supprimer') {
      return supprimerChanson(t, () => {
        titres.splice(titres.indexOf(t), 1);
        b.closest('.carte')?.remove();
        majEnvoiGroupe();
      });
    }
  });
  // Envoyer tous les brouillons d'un coup
  function majEnvoiGroupe() {
    const n = titres.filter((x) => ['brouillon', 'refuse'].includes(x.statut)).length;
    const bt = $('#envoyer-tous');
    if (!bt) return;
    bt.classList.toggle('cache', n < 2);
    bt.textContent = `📤 Envoyer les ${n} brouillons pour validation`;
  }
  majEnvoiGroupe();
  $('#envoyer-tous')?.addEventListener('click', async (e) => {
    const liste = titres.filter((x) => ['brouillon', 'refuse'].includes(x.statut));
    if (!liste.length || !confirm(`Envoyer ${liste.length} titres à l'administrateur pour validation ?`)) return;
    e.target.disabled = true;
    const { error } = await sb.from('titres').update({ statut: 'en_attente_paiement' }).in('id', liste.map((x) => x.id));
    e.target.disabled = false;
    if (error) return erreur(error);
    liste.forEach((t) => { t.statut = 'en_attente_paiement'; const c = $(`#mes-titres [data-id="${t.id}"]`)?.closest('.carte'); if (c) c.outerHTML = carteMonTitre(t); });
    toast(`✓ ${liste.length} titres envoyés pour validation.`);
    majEnvoiGroupe();
  });
}

// Renommer une chanson : seul le titre change (lectures, auditeurs, pochette, paroles… conservés)
function renommerTitre(t, apres) {
  ouvrirModale(`
    <h2 style="margin-top:0">✏ Renommer la chanson</h2>
    <label for="nouveau-titre">Nouveau titre</label>
    <input id="nouveau-titre" maxlength="150" value="${esc(t.titre)}" autocomplete="off">
    <p class="doux petit">Seul le titre change : lectures, auditeurs, pochette, paroles, commentaires et j'aime sont conservés.</p>
    <button class="btn plein" id="ok-renommer">Enregistrer</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  const i = $('#nouveau-titre'); i.focus(); i.select();
  i.onkeydown = (e) => { if (e.key === 'Enter') $('#ok-renommer').click(); };
  $('#ok-renommer').onclick = async () => {
    const nouveau = i.value.trim().replace(/\s+/g, ' ');
    if (!nouveau) return toast('Le titre ne peut pas être vide.', true);
    if (nouveau === t.titre) return fermerModale();
    const b = $('#ok-renommer'); b.disabled = true;
    const { error } = await sb.from('titres').update({ titre: nouveau }).eq('id', t.id);
    b.disabled = false;
    if (error) return erreur(error);
    const ancien = t.titre; t.titre = nouveau;
    (etat.catalogue || []).forEach((x) => { if (x.id === t.id) x.titre = nouveau; });
    (etat.file || []).forEach((x) => { if (x.id === t.id) x.titre = nouveau; });
    if (etat.enCours?.id === t.id) { etat.enCours.titre = nouveau; const z = $('#lecteur-titre'); if (z) z.textContent = nouveau; }
    fermerModale(); toast(`✓ « ${ancien} » s'appelle maintenant « ${nouveau} ».`);
    apres?.();
  };
}
// Supprimer une chanson : réservé à l'administrateur (le serveur le vérifie aussi) ; ses fichiers sont effacés du stockage
function supprimerChanson(t, apres) {
  if (!estAdmin()) return;
  ouvrirModale(`<h3 style="margin-top:0">🗑 Supprimer « ${esc(t.titre)} » ?</h3>
    <p>La chanson disparaîtra de MongongoWay pour tout le monde, avec son audio${t.video_path ? ', son clip' : ''}, ses écoutes, ses « j'aime » et ses commentaires.</p>
    <p style="color:var(--rouge)"><b>C'est définitif : elle ne pourra pas être récupérée.</b></p>
    <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn danger" id="ok-suppr-titre">Supprimer définitivement</button></div>`);
  $('#ok-suppr-titre').onclick = async (e) => {
    e.target.disabled = true;
    const { data, error } = await sb.from('titres').delete().eq('id', t.id).select('id');
    if (error || !data?.length) { e.target.disabled = false; return erreur(error || new Error('Suppression refusée.')); }
    fermerModale();
    // La chanson supprimée ne doit plus jouer nulle part (clip de la page ou lecteur du bas)
    if (etat.clipPage?.t?.id === t.id) { try { etat.clipPage.v.pause(); } catch (_) {} etat.clipPage = null; }
    if (etat.enCours?.id === t.id) fermerLecteur();
    etat.file = (etat.file || []).filter((x) => x.id !== t.id);
    toast(`« ${t.titre} » a été supprimée.`);
    apres?.();
  };
}
function carteMonTitre(t) {
  const frais = etat.tarifs.frais_depot_titre;
  return `
    <div class="carte" style="display:flex;gap:12px;align-items:flex-start">
      ${imgPochette(t.pochette_path)}
      <div style="flex:1;min-width:0">
        <h3>${esc(t.titre)}${t.video_path ? ' <span class="badge-clip">CLIP</span>' : ''}</h3>
        <span class="badge ${t.statut}">${STATUTS_TITRE[t.statut]}</span>
        ${t.statut === 'refuse' && t.motif_refus ? `<p class="petit" style="color:var(--rouge)">Motif : ${esc(t.motif_refus)}</p>` : ''}
        ${t.statut === 'publie' ? `<p class="doux petit" style="margin:6px 0 0">${t.nb_ecoutes} lectures · ${t.nb_auditeurs || 0} auditeurs · ${t.nb_telechargements} téléchargements</p>` : ''}
        ${['brouillon', 'refuse'].includes(t.statut) ? `<p class="doux petit" style="margin:6px 0 0">Frais de dépôt : ${montant(frais?.montant, frais?.devise)}</p>` : ''}
        <div class="boutons">
          <button class="btn secondaire petit" data-action="ecouter" data-id="${t.id}">▶ Écouter</button>
          <button class="btn secondaire petit" data-action="renommer" data-id="${t.id}">✏ Renommer</button>
          ${['brouillon', 'refuse'].includes(t.statut) ? `<button class="btn petit" data-action="envoyer" data-id="${t.id}">Envoyer pour validation</button>` : ''}
          ${estAdmin() ? `<button class="btn danger petit" data-action="supprimer" data-id="${t.id}">🗑 Supprimer</button>` : ''}
        </div>
      </div>
    </div>`;
}

// =========================================================
// DÉPÔT D'UN TITRE
// =========================================================
// Formats audio que les navigateurs savent lire directement ; les autres (WMA, APE, AC3, AMR…) sont convertis en MP3
const FORMATS_LISIBLES = ['mp3', 'm4a', 'aac', 'mp4', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm', 'weba', '3gp'];
const extension = (nom) => (String(nom).split('.').pop() || '').toLowerCase();
const formatLisible = (f) => FORMATS_LISIBLES.includes(extension(f.name)) || (!!f.type && /^audio\/(mpeg|mp3|mp4|aac|x-m4a|wav|x-wav|ogg|opus|flac|webm)$/.test(f.type) && extension(f.name) !== 'wma');

function ouvrirBaseConversion() {
  return new Promise((ok, ko) => {
    const q = indexedDB.open('mongongo-conversion', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('travail');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => ko(q.error);
  });
}
async function travailConversion(action, valeur) {
  const db = await ouvrirBaseConversion();
  return new Promise((ok, ko) => {
    const tx = db.transaction('travail', action === 'lire' ? 'readonly' : 'readwrite');
    const st = tx.objectStore('travail');
    const q = action === 'lire' ? st.get('courant') : action === 'effacer' ? st.delete('courant') : st.put(valeur, 'courant');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => ko(q.error);
  });
}

async function vueDeposer(param) {
  await chargerProfil();
  if (etat.artiste?.statut !== 'valide') { location.hash = '#/artiste'; return; }
  const prixDefaut = etat.tarifs.prix_telechargement_defaut?.montant ?? 2;
  const prixVideoDefaut = etat.tarifs.prix_video_defaut?.montant ?? 3;
  // Albums déjà utilisés par l'artiste (suggestions)
  const { data: mesAlbums } = await sb.from('titres').select('album, piste').eq('artiste_id', etat.artiste.id).not('album', 'is', null);
  const { data: tableAlbums } = await sb.from('albums').select('nom, pochette_path').eq('artiste_id', etat.artiste.id);
  const albums = [...new Set([...(mesAlbums || []).map((x) => x.album), ...(tableAlbums || []).map((x) => x.nom)])].sort((a, b) => a.localeCompare(b, 'fr'));

  vue.innerHTML = `
    <h1>Déposer</h1>
    <div class="choix-nombre" role="tablist">
      <button type="button" data-nombre="un" class="actif">Un titre</button>
      <button type="button" data-nombre="plusieurs">Plusieurs titres</button>
    </div>
    <form id="form-depot">
      <div id="bloc-titre-unique">
        <label for="d-titre">Titre de la chanson</label>
        <input id="d-titre" maxlength="120">
      </div>
      <label for="d-genre">Genre</label>
      <select id="d-genre">${GENRES.map((g) => `<option>${g}</option>`).join('')}</select>

      <label>Que déposez-vous ?</label>
      <div class="choix-depot">
        <label><input type="radio" name="mode" value="video" checked><span>🎬 <b>Vidéo</b><br><span class="doux petit">Le clip est publié tel quel</span></span></label>
        <label><input type="radio" name="mode" value="audio"><span>🎵 <b>Audio</b><br><span class="doux petit">Une vidéo est créée avec la pochette, le titre et votre nom</span></span></label>
      </div>

      <div id="bloc-mode-video">
        <label for="d-video" id="lbl-video">Vidéo du chant (MP4, 50 Mo max. après compression)</label>
        <input id="d-video" type="file" accept="video/mp4,video/webm,video/quicktime,video/3gpp,.mp4,.mov,.webm,.3gp">
        <p class="doux petit" style="margin:6px 0 0">Les croyants pourront l'écouter, et la télécharger en audio (le son est tiré de la vidéo) ou en vidéo.</p>
        <div id="bloc-compression" class="carte cache" style="margin:10px 0 0"></div>
      </div>
      <div id="bloc-mode-audio" class="cache">
        <label for="d-audio" id="lbl-audio">Fichier audio (MP3, M4A, WAV…)</label>
        <input id="d-audio" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac">
        <p class="doux petit" style="margin:6px 0 0">MongongoWay crée automatiquement la vidéo à partir de votre pochette, du titre et de votre nom d'artiste. Aperçu :</p>
        <canvas id="apercu-video" width="480" height="480" class="apercu-video"></canvas>
        <div id="info-audio" class="doux petit"></div>
      </div>

      <div id="bloc-lot" class="cache">
        <p class="doux petit" style="margin:8px 0 0">Vérifiez le titre de chaque chanson (il est repris du nom du fichier) et l'ordre des pistes. Les titres sont déposés l'un après l'autre.</p>
        <div id="bandeau-conv"></div>
        <div id="liste-lot" class="liste-lot"></div>
      </div>

      <label for="d-pochette" id="lbl-pochette">Pochette (image carrée, 5 Mo max., facultatif)</label>
      <input id="d-pochette" type="file" accept="image/jpeg,image/png,image/webp">

      <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
        <div>
          <label for="d-album">Album (facultatif)</label>
          <input id="d-album" list="albums" maxlength="120" placeholder="Ex. Libala">
          <datalist id="albums">${albums.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
        </div>
        <div>
          <label for="d-piste" id="lbl-piste">N° de piste</label>
          <input id="d-piste" type="number" min="1" step="1" placeholder="1">
        </div>
      </div>

      <div id="info-album" class="info-album cache"></div>

      <label for="d-prix">Prix du téléchargement audio (USD)</label>
      <input id="d-prix" type="number" min="0.1" step="0.1" value="${prixDefaut}" required>
      <div id="bloc-prix-video" class="cache">
        <label for="d-prix-video">Prix du téléchargement vidéo (USD)</label>
        <input id="d-prix-video" type="number" min="0.1" step="0.1" value="${prixVideoDefaut}">
      </div>
      <div id="bloc-paroles">
        <label for="d-paroles">Paroles (facultatif)</label>
        <textarea id="d-paroles"></textarea>
      </div>
      <div class="progression cache" id="prog"><div></div></div>
      <div id="erreur-depot" class="carte cache" style="border-color:var(--rouge);margin-top:14px"></div>
      <button class="btn plein" type="submit" id="btn-depot">Enregistrer le titre</button>
      <p class="doux petit" style="text-align:center">Les titres sont d'abord enregistrés en brouillon. Vous les enverrez ensuite à l'administrateur pour validation.</p>
    </form>`;

  const modeDepot = () => $('input[name=mode]:checked')?.value || 'video';
  let plusieurs = false;
  let lot = [];          // [{ fichier, titre, etat, son?, info? }]
  let sonDepot = null, infoVid = null;
  const debutPiste = () => {
    const n = (mesAlbums || []).filter((x) => x.album === $('#d-album').value.trim()).reduce((m, x) => Math.max(m, x.piste || 0), 0);
    return Number($('#d-piste').value) || n + 1;
  };
  const champFichier = () => (modeDepot() === 'audio' ? $('#d-audio') : $('#d-video'));

  let pochetteAlbumFichier = null;
  const dessinerApercu = () => {
    if (modeDepot() !== 'audio' || plusieurs) return;
    dessinerImageVideo($('#apercu-video'), { titre: $('#d-titre').value.trim() || 'Titre de la chanson', artiste: etat.artiste?.nom_scene || '', pochette: $('#d-pochette').files[0] || pochetteAlbumFichier }).catch(() => {});
  };

  // Liste des chansons sélectionnées (mode « plusieurs titres »)
  const titreDepuisFichier = (nom) => nom.replace(/\.[^.]+$/, '').replace(/^\s*\d{1,3}(?:\s*[-_.)]\s*|\s+)(?=\S)/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Sans titre';
  const afficherLot = () => {
    const d = debutPiste(), avecAlbum = !!$('#d-album').value.trim();
    $('#liste-lot').innerHTML = lot.length ? lot.map((x, i) => `
      <div class="ligne-lot ${x.etat || ''}" data-i="${i}">
        <span class="num-lot">${avecAlbum ? d + i : i + 1}</span>
        <div class="corps-lot">
          <input value="${esc(x.titre)}" maxlength="120" data-titre="${i}" aria-label="Titre de la chanson ${i + 1}">
          <span class="doux petit">${esc(x.fichier.name)} · ${(x.fichier.size / 1048576).toFixed(1).replace('.', ',')} Mo${x.aConvertir ? ` · <b class="a-convertir">⚠ ${esc(extension(x.fichier.name).toUpperCase())} : à convertir en MP3</b>` : ''}${x.converti && !x.message ? ' · <b style="color:#2fae6f">✓ converti en MP3</b>' : ''}${x.message ? ' · ' + esc(x.message) : ''}</span>
        </div>
        <div class="outils-lot">
          <button type="button" data-monter="${i}" title="Monter" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-descendre="${i}" title="Descendre" ${i === lot.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" data-enlever="${i}" title="Enlever">✕</button>
        </div>
      </div>`).join('') : '<p class="doux petit">Aucune chanson choisie.</p>';
    $('#btn-depot').textContent = lot.length > 1 ? `Enregistrer les ${lot.length} titres` : 'Enregistrer le titre';
    $('#bloc-lot').classList.toggle('cache', !lot.length);
    const nbConv = lot.filter((x) => x.aConvertir).length;
    const formats = [...new Set(lot.filter((x) => x.aConvertir).map((x) => extension(x.fichier.name).toUpperCase()))].join(', ');
    $('#bandeau-conv').innerHTML = nbConv ? bandeauConversion(nbConv, formats) : '';
    $('#btn-convertir')?.addEventListener('click', allerConvertir);
  };
  $('#liste-lot').addEventListener('input', (e) => { const i = e.target.dataset.titre; if (i != null) lot[i].titre = e.target.value; });
  $('#liste-lot').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const i = Number(b.dataset.monter ?? b.dataset.descendre ?? b.dataset.enlever);
    if (b.dataset.monter != null) [lot[i - 1], lot[i]] = [lot[i], lot[i - 1]];
    else if (b.dataset.descendre != null) [lot[i + 1], lot[i]] = [lot[i], lot[i + 1]];
    else lot.splice(i, 1);
    afficherLot();
  });

  const majAffichage = () => {
    const audioMode = modeDepot() === 'audio';
    $$('.choix-nombre button').forEach((b) => b.classList.toggle('actif', (b.dataset.nombre === 'plusieurs') === plusieurs));
    $('#bloc-mode-video').classList.toggle('cache', audioMode);
    $('#bloc-mode-audio').classList.toggle('cache', !audioMode);
    $('#bloc-titre-unique').classList.toggle('cache', plusieurs);
    $('#bloc-paroles').classList.toggle('cache', plusieurs);
    $('#apercu-video').classList.toggle('cache', plusieurs);
    $('#apercu-video').previousElementSibling.classList.toggle('cache', plusieurs);
    $('#bloc-compression').classList.add('cache');
    $('#d-video').multiple = $('#d-audio').multiple = plusieurs;
    $('#lbl-video').textContent = plusieurs ? 'Vidéos des chants (sélection multiple)' : 'Vidéo du chant (MP4, 50 Mo max. après compression)';
    $('#lbl-audio').textContent = plusieurs ? 'Fichiers audio (sélection multiple)' : 'Fichier audio (MP3, M4A, WAV…)';
    $('#lbl-pochette').textContent = plusieurs ? 'Pochette commune à tous les titres (facultatif)' : 'Pochette (image carrée, 5 Mo max., facultatif)';
    $('#lbl-piste').textContent = plusieurs ? '1re piste' : 'N° de piste';
    $('#bloc-prix-video').classList.toggle('cache', !audioMode && !champFichier().files.length);
    if (plusieurs) afficherLot(); else { $('#bloc-lot').classList.add('cache'); $('#btn-depot').textContent = 'Enregistrer le titre'; }
    dessinerApercu();
  };
  const viderChoix = () => { $('#d-video').value = ''; $('#d-audio').value = ''; lot = []; sonDepot = null; infoVid = null; $('#info-audio').textContent = ''; };
  $$('.choix-nombre button').forEach((b) => b.onclick = () => { plusieurs = b.dataset.nombre === 'plusieurs'; viderChoix(); majAffichage(); });
  $$('input[name=mode]').forEach((x) => x.onchange = () => { viderChoix(); majAffichage(); });
  $('#d-titre').addEventListener('input', () => { clearTimeout(dessinerApercu.t); dessinerApercu.t = setTimeout(dessinerApercu, 300); });
  $('#d-pochette').addEventListener('change', dessinerApercu);
  // Pochette de l'album choisi : reprise automatiquement par le titre (et par la vidéo créée)
  const majInfoAlbum = async () => {
    const nom = $('#d-album').value.trim();
    const zone = $('#info-album');
    const alb = (tableAlbums || []).find((x) => x.nom === nom);
    pochetteAlbumFichier = null;
    if (!nom) { zone.classList.add('cache'); $('#lbl-pochette').textContent = 'Pochette (image carrée, 5 Mo max., facultatif)'; dessinerApercu(); return; }
    zone.classList.remove('cache');
    if (alb?.pochette_path) {
      zone.innerHTML = `<img src="${esc(urlPochette(alb.pochette_path))}" alt=""><div><b>Pochette de l'album « ${esc(nom)} »</b><br><span class="doux petit">Elle sera reprise automatiquement. Choisissez une autre image ci-dessus seulement si ce titre doit avoir sa propre pochette.</span></div>`;
      $('#lbl-pochette').textContent = 'Pochette propre à ce titre (facultatif : sinon celle de l\'album)';
      try { const r = await fetch(urlPochette(alb.pochette_path)); if (r.ok && $('#d-album').value.trim() === nom) { const b = await r.blob(); pochetteAlbumFichier = new File([b], 'pochette-album.' + ((b.type || '').split('/')[1] || 'jpg'), { type: b.type || 'image/jpeg' }); } } catch (_) {}
    } else {
      zone.innerHTML = `<div class="grand-icone">💿</div><div><b>${alb ? `L'album « ${esc(nom)} » n'a pas encore de pochette` : `Nouvel album « ${esc(nom)} »`}</b><br><span class="doux petit">La pochette choisie ci-dessus deviendra la pochette de l'album : les titres suivants la reprendront automatiquement.</span></div>`;
      $('#lbl-pochette').textContent = 'Pochette de l\'album (image carrée, 5 Mo max.)';
    }
    dessinerApercu();
  };
  $('#d-album').oninput = () => {
    $('#d-piste').placeholder = String(debutPiste());
    if (plusieurs) afficherLot();
    clearTimeout(majInfoAlbum.t); majInfoAlbum.t = setTimeout(majInfoAlbum, 250);
  };
  $('#d-piste').oninput = () => { if (plusieurs) afficherLot(); };

  const bandeauConversion = (n, formats) => `
    <div class="carte bandeau-conv">
      <div><b>🔄 ${n} fichier${n > 1 ? 's' : ''} au format ${esc(formats)}</b><br><span class="doux petit">Ce format ne peut pas être lu par le navigateur. MongongoWay peut ${n > 1 ? 'les' : 'le'} convertir en MP3, ici, sans perdre vos réglages.</span></div>
      <button type="button" class="btn" id="btn-convertir">Convertir en MP3</button>
    </div>`;
  // Envoie les fichiers à la page de conversion, avec tout le formulaire, puis revient ici
  async function allerConvertir() {
    const b = $('#btn-convertir'); if (b) { b.disabled = true; b.textContent = 'Préparation…'; }
    try {
      const elements = plusieurs ? lot.map((x) => ({ nom: x.fichier.name, titre: x.titre, blob: x.fichier, aConvertir: !!x.aConvertir, converti: !!x.converti, etat: x.etat === 'fait' ? 'fait' : null }))
        : [{ nom: champFichier().files[0].name, titre: $('#d-titre').value, blob: champFichier().files[0], aConvertir: true }];
      await travailConversion('ecrire', {
        fichiers: elements, cree_le: Date.now(),
        formulaire: { plusieurs, mode: 'audio', genre: $('#d-genre').value, album: $('#d-album').value, piste: $('#d-piste').value,
          prix: $('#d-prix').value, prixVideo: $('#d-prix-video').value, titre: $('#d-titre').value, paroles: $('#d-paroles').value,
          pochette: $('#d-pochette').files[0] || null }
      });
      location.href = 'convertir.html';
    } catch (err) { erreur(err); if (b) { b.disabled = false; b.textContent = 'Convertir en MP3'; } }
  }

  const ajouterAuLot = (fichiers) => {
    for (const f of fichiers) if (!lot.some((x) => x.fichier.name === f.name && x.fichier.size === f.size)) lot.push({ fichier: f, titre: titreDepuisFichier(f.name), aConvertir: modeDepot() === 'audio' && !formatLisible(f) });
    lot.sort((a, b) => a.fichier.name.localeCompare(b.fichier.name, 'fr', { numeric: true }));
    afficherLot();
  };

  $('#d-audio').onchange = async () => {
    const fs = [...$('#d-audio').files];
    if (plusieurs) { ajouterAuLot(fs); $('#d-audio').value = ''; return; }
    const f = fs[0]; sonDepot = null;
    const info = $('#info-audio');
    if (!f) { info.textContent = ''; return; }
    info.textContent = 'Lecture du fichier audio…';
    const proposer = () => { info.innerHTML = bandeauConversion(1, extension(f.name).toUpperCase()); $('#btn-convertir').onclick = allerConvertir; };
    if (!formatLisible(f)) return proposer();
    try {
      sonDepot = await decoderAudio(f);
      info.textContent = `${(f.size / 1048576).toFixed(1).replace('.', ',')} Mo · ${duree(Math.round(sonDepot.duration))}`;
    } catch (err) { proposer(); }
  };

  // Analyse de la vidéo choisie et proposition de compression
  $('#d-video').onchange = async () => {
    const fs = [...$('#d-video').files];
    $('#bloc-prix-video').classList.toggle('cache', !fs.length && !lot.length);
    if (plusieurs) { ajouterAuLot(fs); $('#d-video').value = ''; $('#bloc-prix-video').classList.toggle('cache', !lot.length); return; }
    const f = fs[0];
    const bloc = $('#bloc-compression');
    infoVid = null;
    if (!f) { bloc.classList.add('cache'); return; }
    bloc.classList.remove('cache');
    bloc.innerHTML = '<span class="doux petit">Analyse de la vidéo…</span>';
    infoVid = await lireInfosVideo(f);
    const mo = f.size / 1048576;
    const grand = Math.max(infoVid.largeur, infoVid.hauteur);
    const conseil = mo > 20 || grand > 1280;
    const estime = estimerTaille(infoVid.duree);
    const tropLourd = mo > 50;
    bloc.innerHTML = `
      <div class="petit"><b>${mo.toFixed(1).replace('.', ',')} Mo</b> · ${infoVid.largeur}×${infoVid.hauteur} · ${duree(infoVid.duree)}</div>
      <label style="display:flex;gap:10px;align-items:flex-start;color:var(--texte);margin:10px 0 0">
        <input type="radio" name="compr" value="oui" ${conseil || tropLourd ? 'checked' : ''} style="width:auto;margin-top:4px">
        <span><b>Compresser en ${grand > 1280 || infoVid.largeur > 1280 ? '720p' : 'qualité allégée'}</b>${conseil ? ' (recommandé)' : ''}<br><span class="doux petit">${infoVid.duree && estime < mo ? `Environ ${estime} Mo` : 'Fichier plus léger'} · plus rapide à envoyer et à regarder</span></span>
      </label>
      <label style="display:flex;gap:10px;align-items:flex-start;color:var(--texte);margin:8px 0 0">
        <input type="radio" name="compr" value="non" ${!conseil && !tropLourd ? 'checked' : ''} ${tropLourd ? 'disabled' : ''} style="width:auto;margin-top:4px">
        <span><b>Garder l'original</b><br><span class="doux petit">${tropLourd ? 'Impossible : plus de 50 Mo' : 'Aucune perte de qualité'}</span></span>
      </label>`;
  };

  const uid = etat.session.user.id;

  // Prépare et envoie UN titre. `avancer(fraction 0→1, message)` ; `etape.nom` sert au message d'erreur.
  async function publierUnTitre(o, avancer, etape) {
    const horo = o.horo;
    let cheminAud = null, cheminVid = null, largeur = null, hauteur = null, dureeSec = null, origine = o.mode;
    if (o.mode === 'video') {
      let fVid = o.fichier;
      etape.nom = 'analyse de la vidéo';
      const info = o.info || await lireInfosVideo(fVid);
      const mo = fVid.size / 1048576;
      const compresser = o.compresser ?? (mo > 20 || Math.max(info.largeur, info.hauteur) > 1280);
      if (!compresser && fVid.size > 50 * 1024 * 1024) throw new Error('Vidéo trop lourde (50 Mo max.) : choisissez « Compresser ».');
      if (compresser) {
        const avant = fVid.size;
        etape.nom = 'compression de la vidéo';
        avancer(0.02, 'Compression de la vidéo…');
        try {
          const res = await compresserVideo(fVid, info, (x, m) => avancer(0.02 + x * 0.45, `${m === 'lent' ? 'Compression (gardez l\'écran allumé)' : 'Compression de la vidéo'}… ${Math.round(x * 100)} %`));
          if (res.size < avant) fVid = res;
        } catch (err) {
          console.error(err);
          if (avant > 50 * 1024 * 1024) throw new Error('La compression a échoué sur ce téléphone. Compressez la vidéo avec une autre application (ex. CapCut, en 720p), puis réessayez.');
          toast('Compression impossible sur ce téléphone : la vidéo originale sera envoyée.');
        }
        if (fVid.size > 50 * 1024 * 1024) throw new Error('Même compressée, la vidéo dépasse 50 Mo. Raccourcissez-la ou compressez-la avec une autre application.');
      }
      const infoFinale = await lireInfosVideo(fVid);
      dureeSec = Math.round(infoFinale.duree || info.duree || 0) || null;
      largeur = infoFinale.largeur || null; hauteur = infoFinale.hauteur || null;
      const extV = fVid.type === 'video/webm' ? 'webm' : fVid.type === 'video/mp4' && !fVid.name ? 'mp4' : (fVid.name.split('.').pop() || 'mp4').toLowerCase();
      const typeV = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp' }[extV] || fVid.type || 'video/mp4';
      cheminVid = `${uid}/${horo}.${extV}`;
      etape.nom = 'envoi de la vidéo';
      let dernier = 0.5;
      await envoyerFichier('videos', cheminVid, fVid, typeV, (x, detail) => { if (x === null) return avancer(dernier, `Envoi de la vidéo : ${detail}`); dernier = 0.5 + x * 0.45; avancer(dernier, `Envoi de la vidéo… ${Math.round(x * 100)} %${detail ? ' · ' + detail : ''}`); });
    } else {
      const fAud = o.fichier;
      etape.nom = 'lecture de l\'audio';
      avancer(0.02, 'Lecture de l\'audio…');
      const son = o.son || await decoderAudio(fAud);
      dureeSec = Math.round(son.duration) || null;
      if (son.duration > 20 * 60) throw new Error('Audio trop long (20 minutes maximum).');
      // Audio d'origine s'il est accepté (MP3/M4A ≤ 30 Mo), sinon conversion en MP3
      const typesOk = ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/m4a'];
      let fichierAudio = fAud, typeA = fAud.type === 'audio/mp3' ? 'audio/mpeg' : fAud.type, extA = (fAud.name.split('.').pop() || '').toLowerCase();
      if (!typesOk.includes(fAud.type) || fAud.size > 30 * 1024 * 1024) {
        etape.nom = 'conversion de l\'audio';
        const r = await convertirAudio(fAud, son, (x) => avancer(0.04 + x * 0.16, `Conversion de l'audio… ${Math.round(x * 100)} %`));
        fichierAudio = r.fichier; typeA = r.type; extA = r.ext;
        if (fichierAudio.size > 30 * 1024 * 1024) throw new Error('Audio trop lourd, même converti (30 Mo max.).');
      }
      if (typeA === 'audio/m4a') typeA = 'audio/x-m4a';
      if (!extA || extA.length > 4) extA = typeA === 'audio/mpeg' ? 'mp3' : 'm4a';
      // Création de la vidéo sur le téléphone
      etape.nom = 'création de la vidéo';
      let video = null;
      try {
        video = await creerVideoDepuisAudio(son, { titre: o.titre, artiste: etat.artiste?.nom_scene || '', pochette: o.pochette }, (x) => avancer(0.2 + x * 0.3, `Création de la vidéo… ${Math.round(x * 100)} % (gardez l'écran allumé)`));
        if (video.fichier.size > 50 * 1024 * 1024) video = null;
      } catch (err) {
        console.error(err);
        o.sansVideo = true;
      }
      cheminAud = `${uid}/${horo}.${extA}`;
      etape.nom = 'envoi de l\'audio';
      let dernier = 0.5;
      await envoyerFichier('audio', cheminAud, fichierAudio, typeA, (x, detail) => { if (x === null) return avancer(dernier, `Envoi de l'audio : ${detail}`); dernier = 0.5 + x * 0.2; avancer(dernier, `Envoi de l'audio… ${Math.round(x * 100)} %`); });
      if (video) {
        cheminVid = `${uid}/${horo}.mp4`; largeur = video.largeur; hauteur = video.hauteur;
        etape.nom = 'envoi de la vidéo créée';
        dernier = 0.7;
        await envoyerFichier('videos', cheminVid, video.fichier, 'video/mp4', (x, detail) => { if (x === null) return avancer(dernier, `Envoi de la vidéo : ${detail}`); dernier = 0.7 + x * 0.25; avancer(dernier, `Envoi de la vidéo… ${Math.round(x * 100)} %`); });
      } else o.sansVideo = true;
    }
    etape.nom = 'enregistrement du titre';
    avancer(0.97, 'Enregistrement…');
    const { error } = await sb.from('titres').insert({
      artiste_id: etat.artiste.id, titre: o.titre, genre: o.genre, album: o.album, piste: o.piste,
      paroles: o.paroles || null,
      audio_path: cheminAud, video_path: cheminVid,
      video_largeur: largeur, video_hauteur: hauteur,
      pochette_path: o.cheminImg, duree_sec: dureeSec,
      prix_telechargement: o.prix, prix_video: o.prixVideo,
      devise: 'USD', origine
    });
    if (error) throw error;
    avancer(1, 'Terminé ✓');
  }

  async function envoyerPochette(fImg, horo, etape) {
    if (!fImg) return null;
    etape.nom = 'envoi de la pochette';
    const chemin = `${uid}/${horo}.${(fImg.name.split('.').pop() || 'jpg').toLowerCase()}`;
    const upI = await sb.storage.from('pochettes').upload(chemin, fImg, { contentType: fImg.type, upsert: true });
    if (upI.error) throw upI.error;
    return chemin;
  }

  // Retour de la page de conversion : on remet le formulaire tel qu'il était, avec les fichiers convertis
  if (param === 'reprise') {
    const t = await travailConversion('lire').catch(() => null);
    history.replaceState(history.state, '', location.pathname + location.search + '#/deposer');
    if (t?.fichiers?.length) {
      const f = t.formulaire || {};
      const mettreFichier = (input, fichier) => { try { const dt = new DataTransfer(); dt.items.add(fichier); input.files = dt.files; return true; } catch (_) { return false; } };
      plusieurs = !!f.plusieurs;
      $('input[name=mode][value=audio]').checked = true;
      $('#d-genre').value = f.genre || $('#d-genre').value;
      $('#d-album').value = f.album || ''; $('#d-piste').value = f.piste || ''; majInfoAlbum();
      if (f.prix) $('#d-prix').value = f.prix;
      if (f.prixVideo) $('#d-prix-video').value = f.prixVideo;
      $('#d-titre').value = f.titre || ''; $('#d-paroles').value = f.paroles || '';
      if (f.pochette) mettreFichier($('#d-pochette'), f.pochette);
      majAffichage();
      const convertis = t.fichiers.filter((x) => x.converti).length, restants = t.fichiers.filter((x) => x.aConvertir).length;
      if (plusieurs) {
        lot = t.fichiers.map((x) => ({ fichier: x.blob, titre: x.titre || titreDepuisFichier(x.nom), aConvertir: !!x.aConvertir, converti: !!x.converti, etat: x.etat || null }));
        $('#bloc-prix-video').classList.remove('cache');
        afficherLot();
      } else if (mettreFichier($('#d-audio'), t.fichiers[0].blob)) {
        $('#d-audio').dispatchEvent(new Event('change'));
      }
      dessinerApercu();
      await travailConversion('effacer').catch(() => {});
      toast(restants ? `${convertis} fichier${convertis > 1 ? 's' : ''} converti${convertis > 1 ? 's' : ''}, ${restants} en échec.` : `✓ ${convertis} fichier${convertis > 1 ? 's' : ''} converti${convertis > 1 ? 's' : ''} en MP3. Vous pouvez enregistrer.`, !!restants);
    }
  }

  const horoUnique = Date.now();   // même nom de fichier en cas de nouvel essai : rien n'est envoyé deux fois
  $('#form-depot').onsubmit = async (e) => {
    e.preventDefault();
    const fImg = $('#d-pochette').files[0];
    if (fImg && fImg.size > 5 * 1024 * 1024) return toast('Image trop lourde (5 Mo max.).', true);
    const album = $('#d-album').value.trim() || null;
    const commun = {
      mode: modeDepot(), genre: $('#d-genre').value, album, pochette: fImg || pochetteAlbumFichier,
      prix: Number($('#d-prix').value), prixVideo: Number($('#d-prix-video').value || prixVideoDefaut)
    };
    const bouton = $('#btn-depot'); bouton.disabled = true;
    const prog = $('#prog'); prog.classList.remove('cache');
    const zoneErr = $('#erreur-depot'); zoneErr.classList.add('cache');
    let verrouEcran = null;
    try { verrouEcran = await navigator.wakeLock?.request('screen'); } catch (_) {}
    const fin = () => { try { verrouEcran?.release(); } catch (_) {} };

    // ---------- UN titre ----------
    if (!plusieurs) {
      const fichier = champFichier().files[0];
      const titre = $('#d-titre').value.trim();
      if (!titre) { bouton.disabled = false; prog.classList.add('cache'); fin(); $('#d-titre').focus(); return toast('Indiquez le titre de la chanson.', true); }
      if (!fichier) { bouton.disabled = false; prog.classList.add('cache'); fin(); return toast(commun.mode === 'audio' ? 'Choisissez le fichier audio.' : 'Choisissez la vidéo du chant.', true); }
      if (commun.mode === 'audio' && $('#btn-convertir')) { bouton.disabled = false; prog.classList.add('cache'); fin(); $('#info-audio').scrollIntoView({ behavior: 'smooth', block: 'center' }); return toast('Convertissez d\'abord le fichier en MP3 (bouton « Convertir en MP3 »).', true); }
      const etape = { nom: 'préparation' };
      const avancer = (x, msg) => { prog.firstElementChild.style.width = Math.round(x * 100) + '%'; bouton.textContent = msg; };
      try {
        const cheminImg = await envoyerPochette(fImg, horoUnique, etape);
        const o = { ...commun, fichier, titre, horo: horoUnique, cheminImg, son: sonDepot, info: infoVid,
          compresser: commun.mode === 'video' && $('input[name=compr]:checked') ? $('input[name=compr]:checked').value !== 'non' : undefined,
          piste: Number($('#d-piste').value) || (album ? Number($('#d-piste').placeholder) || null : null),
          paroles: $('#d-paroles').value.trim() };
        await publierUnTitre(o, avancer, etape);
        fin();
        toast(o.sansVideo ? 'Titre enregistré (audio seul : la vidéo n\'a pas pu être créée sur ce téléphone). Envoyez-le pour validation.' : 'Titre enregistré. Envoyez-le maintenant pour validation.');
        location.hash = '#/artiste';
      } catch (err) {
        erreur(err); fin();
        zoneErr.innerHTML = `<b style="color:var(--rouge)">Échec à l'étape : ${esc(etape.nom)}</b><p class="petit" style="margin:6px 0 0">${esc(err?.message || String(err))}</p><p class="doux petit" style="margin:6px 0 0">Réessayez : les fichiers déjà envoyés seront réutilisés. Si l'erreur revient, faites une capture de ce message.</p>`;
        zoneErr.classList.remove('cache');
        zoneErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        bouton.disabled = false; bouton.textContent = 'Réessayer';
        prog.classList.add('cache');
      }
      return;
    }

    // ---------- PLUSIEURS titres ----------
    const aFaire = lot.filter((x) => x.etat !== 'fait');
    if (!aFaire.length) { bouton.disabled = false; prog.classList.add('cache'); fin(); return toast(lot.length ? 'Tous les titres sont déjà enregistrés.' : (commun.mode === 'audio' ? 'Choisissez les fichiers audio.' : 'Choisissez les vidéos.'), true); }
    if (lot.some((x) => !x.titre.trim())) { bouton.disabled = false; prog.classList.add('cache'); fin(); return toast('Chaque chanson doit avoir un titre.', true); }
    if (lot.some((x) => x.aConvertir && x.etat !== 'fait')) { bouton.disabled = false; prog.classList.add('cache'); fin(); $('#bandeau-conv').scrollIntoView({ behavior: 'smooth', block: 'center' }); return toast('Convertissez d\'abord les fichiers en MP3 (bouton « Convertir en MP3 »).', true); }
    $$('#liste-lot input, #liste-lot button, .choix-nombre button, input[name=mode]').forEach((x) => x.disabled = true);
    const etape = { nom: 'envoi de la pochette' };
    let cheminImg = null;
    try { cheminImg = await envoyerPochette(fImg, horoUnique, etape); }
    catch (err) { erreur(err); toast('La pochette n\'a pas pu être envoyée : les titres seront déposés sans pochette.', true); }
    const debut = debutPiste();
    let reussis = 0, rates = 0, sansVid = 0;
    const raisons = {};
    for (let k = 0; k < lot.length; k++) {
      const x = lot[k];
      if (x.etat === 'fait') continue;
      x.etat = 'en-cours'; x.message = 'en cours…'; afficherLot();
      $$('#liste-lot input, #liste-lot button').forEach((y) => y.disabled = true);
      const ligne = $(`#liste-lot [data-i="${k}"]`);
      ligne?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const et = { nom: 'préparation' };
      const n = aFaire.indexOf(x) + 1;
      const avancer = (f, msg) => {
        prog.firstElementChild.style.width = Math.round(((n - 1 + f) / aFaire.length) * 100) + '%';
        bouton.textContent = `Titre ${n} / ${aFaire.length} · ${msg}`;
      };
      try {
        if (!x.horo) x.horo = Date.now();
        const o = { ...commun, fichier: x.fichier, titre: x.titre.trim(), horo: x.horo, cheminImg, piste: album ? debut + k : null };
        await publierUnTitre(o, avancer, et);
        x.etat = 'fait'; x.message = o.sansVideo ? '✓ enregistré (audio seul)' : '✓ enregistré'; reussis++;
        if (o.sansVideo) sansVid++;
      } catch (err) {
        console.error(err);
        const raison = `${et.nom} : ${err?.message || err}`;
        raisons[raison] = (raisons[raison] || 0) + 1;
        x.etat = 'echec'; x.message = `✗ échec (${raison})`; rates++;
        if (/Format illisible/.test(raison)) { x.aConvertir = true; x.message = ''; x.etat = null; }
      }
      afficherLot();
      $$('#liste-lot input, #liste-lot button').forEach((y) => y.disabled = true);
    }
    fin();
    prog.firstElementChild.style.width = '100%';
    $$('#liste-lot input, #liste-lot button, .choix-nombre button, input[name=mode]').forEach((y) => y.disabled = false);
    afficherLot();
    if (!rates) {
      toast(`${reussis} titre${reussis > 1 ? 's' : ''} enregistré${reussis > 1 ? 's' : ''}${sansVid ? ` (dont ${sansVid} en audio seul)` : ''}. Envoyez-les maintenant pour validation.`);
      location.hash = '#/artiste';
      return;
    }
    zoneErr.innerHTML = `<b style="color:var(--rouge)">${rates} titre${rates > 1 ? 's' : ''} non enregistré${rates > 1 ? 's' : ''}</b><p class="petit" style="margin:6px 0 0">${reussis} titre${reussis > 1 ? 's ont' : ' a'} bien été enregistré${reussis > 1 ? 's' : ''}. Touchez « Réessayer » : seuls les titres en échec seront renvoyés.</p>
      <p class="petit" style="margin:8px 0 0"><b>Cause${Object.keys(raisons).length > 1 ? 's' : ''} :</b></p>
      <ul class="petit" style="margin:4px 0 0;padding-left:18px">${Object.entries(raisons).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n]) => `<li>${esc(t)}${n > 1 ? ` <b>(${n} titres)</b>` : ''}</li>`).join('')}</ul>`;
    zoneErr.classList.remove('cache');
    zoneErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    bouton.disabled = false; bouton.textContent = 'Réessayer les titres en échec';
    prog.classList.add('cache');
  };
}

// Envoi d'un fichier vers Supabase Storage.
// Au-delà de 6 Mo : envoi « résumable » par morceaux (TUS), qui reprend tout seul si la connexion coupe.
async function envoyerFichier(bucket, chemin, fichier, type, progres) {
  if (fichier.size <= 6 * 1024 * 1024) {
    progres?.(0.1);
    const { error } = await sb.storage.from(bucket).upload(chemin, fichier, { contentType: type, upsert: true });
    if (error) throw error;
    progres?.(1);
    return;
  }
  const tus = await import('https://cdn.jsdelivr.net/npm/tus-js-client@4/+esm');
  const Upload = tus.Upload || tus.default?.Upload;
  const { data: { session } } = await sb.auth.getSession();
  const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
  const mo = (o) => (o / 1048576).toFixed(1).replace('.', ',');
  await new Promise((ok, ko) => {
    let dernier = Date.now(), relances = 0, fini = false;
    const envoi = new Upload(fichier, {
      endpoint: `https://${ref}.storage.supabase.co/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000, 30000, 60000],
      headers: { authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_CLE, 'x-upsert': 'true' },
      uploadDataDuringCreation: false,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: bucket, objectName: chemin, contentType: type, cacheControl: '3600' },
      chunkSize: 6 * 1024 * 1024, // imposé par Supabase
      onError: (e) => { fini = true; clearInterval(veille); ko(new Error(traduireErreurEnvoi(e))); },
      onProgress: (fait, total) => { dernier = Date.now(); progres?.(total ? fait / total : 0, `${mo(fait)} / ${mo(total)} Mo`); },
      onChunkComplete: () => { dernier = Date.now(); },
      onSuccess: () => { fini = true; clearInterval(veille); ok(); }
    });
    // Si rien ne bouge pendant 90 s (réseau bloqué), on relance l'envoi là où il s'est arrêté
    const veille = setInterval(() => {
      if (fini || Date.now() - dernier < 90000) return;
      if (++relances > 5) {
        fini = true; clearInterval(veille); envoi.abort();
        return ko(new Error('La connexion est trop faible pour envoyer la vidéo. Essayez en Wi-Fi ou avec un meilleur réseau, puis touchez « Réessayer » : l\'envoi reprendra où il s\'est arrêté.'));
      }
      dernier = Date.now();
      progres?.(null, `connexion lente, nouvelle tentative ${relances}/5…`);
      envoi.abort().then(() => envoi.start());
    }, 5000);
    envoi.findPreviousUploads().then((prec) => {
      if (prec.length) envoi.resumeFromPreviousUpload(prec[0]);
      envoi.start();
    }).catch(() => envoi.start());
  });
}
function traduireErreurEnvoi(e) {
  const m = String(e?.message || e);
  if (/413|too large|exceeded the maximum/i.test(m)) return 'Fichier trop lourd pour le serveur (50 Mo max.).';
  if (/415|mime|content type/i.test(m)) return 'Format de fichier refusé par le serveur.';
  if (/403|401|unauthor|row-level/i.test(m)) return 'Envoi refusé : reconnectez-vous puis réessayez.';
  if (/network|failed to fetch|timeout|xhr/i.test(m)) return 'Connexion internet coupée pendant l\'envoi.';
  return m;
}

// ---------- Compression vidéo sur le téléphone ----------
function lireInfosVideo(fichier) {
  return new Promise((ok) => {
    const v = document.createElement('video');
    const u = URL.createObjectURL(fichier);
    v.preload = 'metadata'; v.muted = true;
    let fait = false;
    const fin = (r) => { if (fait) return; fait = true; URL.revokeObjectURL(u); ok(r); };
    v.onloadedmetadata = () => {
      const res = { largeur: v.videoWidth || 0, hauteur: v.videoHeight || 0, duree: isFinite(v.duration) ? v.duration : 0 };
      if (res.duree) return fin(res);
      // Certaines vidéos (WebM) n'indiquent pas leur durée : on la fait calculer en allant à la fin
      v.ontimeupdate = () => { res.duree = isFinite(v.duration) ? v.duration : 0; fin(res); };
      v.currentTime = 1e7;
      setTimeout(() => fin(res), 6000);
    };
    v.onerror = () => fin({ largeur: 0, hauteur: 0, duree: 0 });
    v.src = u;
    setTimeout(() => fin({ largeur: v.videoWidth || 0, hauteur: v.videoHeight || 0, duree: 0 }), 10000);
  });
}
// Débit visé : environ 28 Mo pour le clip, entre 450 kb/s et 2 Mb/s pour l'image
function debitVideo(dureeSec) {
  const d = Math.max(30, dureeSec || 240);
  return Math.round(Math.min(2_000_000, Math.max(450_000, (28 * 8 * 1e6) / d - 128_000)));
}
function estimerTaille(dureeSec) {
  const d = dureeSec || 240;
  return Math.max(1, Math.round(((debitVideo(d) + 128_000) * d) / 8 / 1048576));
}
// Taille cible : 720p maximum, proportions gardées, dimensions paires
function dimensionsCible(l, h) {
  if (!l || !h) return { largeur: 1280, hauteur: 720 };
  const k = Math.min(1, 1280 / Math.max(l, h), 720 / Math.min(l, h));
  const pair = (x) => Math.max(2, Math.round(x / 2) * 2);
  return { largeur: pair(l * k), hauteur: pair(h * k) };
}

async function compresserVideo(fichier, info, progres) {
  const cible = dimensionsCible(info.largeur, info.hauteur);
  const debit = debitVideo(info.duree);
  // 1) Méthode rapide : encodeur vidéo du téléphone (WebCodecs), sortie MP4 H.264
  if ('VideoEncoder' in window) {
    try {
      const mb = await import('https://cdn.jsdelivr.net/npm/mediabunny@1.61.3/+esm');
      const input = new mb.Input({ source: new mb.BlobSource(fichier), formats: mb.ALL_FORMATS });
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
      const conv = await mb.Conversion.init({
        input, output,
        video: { width: cible.largeur, height: cible.hauteur, fit: 'contain', codec: 'avc', bitrate: debit }
      });
      if (!conv.isValid) throw new Error('Conversion impossible : ' + JSON.stringify(conv.discardedTracks?.map((t) => t.reason)));
      conv.onProgress = (p) => progres?.(p, 'rapide');
      await conv.execute();
      return new File([output.target.buffer], 'clip.mp4', { type: 'video/mp4' });
    } catch (e) {
      console.warn('Compression rapide impossible, passage à la méthode lente', e);
    }
  }
  // 2) Méthode de secours : la vidéo est rejouée et réenregistrée (temps réel)
  return compresserTempsReel(fichier, cible, debit, progres);
}

async function compresserTempsReel(fichier, cible, debit, progres) {
  if (!('MediaRecorder' in window) || !HTMLCanvasElement.prototype.captureStream) throw new Error('Enregistrement vidéo non pris en charge');
  const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('Aucun format d\'enregistrement disponible');
  const u = URL.createObjectURL(fichier);
  const v = document.createElement('video');
  v.src = u; v.playsInline = true; v.preload = 'auto';
  await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(new Error('Vidéo illisible')); });
  const canvas = document.createElement('canvas');
  canvas.width = cible.largeur; canvas.height = cible.hauteur;
  const g = canvas.getContext('2d');
  // Le son passe par Web Audio vers l'enregistreur, sans sortir du haut-parleur
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const actx = new Ctx();
  const dest = actx.createMediaStreamDestination();
  actx.createMediaElementSource(v).connect(dest);
  const flux = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => flux.addTrack(t));
  const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: debit, audioBitsPerSecond: 128_000 });
  const morceaux = [];
  rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
  const arret = new Promise((ok) => { rec.onstop = ok; });
  const dessiner = () => {
    g.drawImage(v, 0, 0, cible.largeur, cible.hauteur);
    if (v.duration) progres?.(v.currentTime / v.duration, 'lent');
    if (!v.ended) requestAnimationFrame(dessiner);
  };
  rec.start(1000);
  await actx.resume();
  await v.play();
  dessiner();
  await new Promise((ok) => { v.onended = ok; });
  rec.stop();
  await arret;
  actx.close();
  URL.revokeObjectURL(u);
  const mime = type.split(';')[0];
  return new File(morceaux, mime === 'video/webm' ? 'clip.webm' : 'clip.mp4', { type: mime });
}

// Tire l'audio d'une vidéo et l'encode en MP3 (128 kb/s), directement sur le téléphone
async function extraireAudio(fichierVideo, progres, sonDecode = null) {
  const lame = await import('https://cdn.jsdelivr.net/npm/@breezystack/lamejs@1.2.7/+esm');
  const Encodeur = lame.Mp3Encoder || lame.default?.Mp3Encoder;
  if (!Encodeur) throw new Error('Encodeur MP3 indisponible');
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ sampleRate: 44100 });
  let son = sonDecode;
  try { if (!son) son = await ctx.decodeAudioData(await fichierVideo.arrayBuffer()); }
  finally { ctx.close?.(); }
  const canaux = Math.min(2, son.numberOfChannels);
  const enc = new Encodeur(canaux, son.sampleRate, 128);
  const g = son.getChannelData(0), d = canaux > 1 ? son.getChannelData(1) : null;
  const n = g.length, bloc = 1152, morceaux = [];
  const vers16 = (src, a, b) => {
    const out = new Int16Array(b - a);
    for (let i = a; i < b; i++) { const v = Math.max(-1, Math.min(1, src[i])); out[i - a] = v < 0 ? v * 0x8000 : v * 0x7fff; }
    return out;
  };
  for (let i = 0, k = 0; i < n; i += bloc, k++) {
    const f = Math.min(n, i + bloc);
    const mp3 = d ? enc.encodeBuffer(vers16(g, i, f), vers16(d, i, f)) : enc.encodeBuffer(vers16(g, i, f));
    if (mp3.length) morceaux.push(new Uint8Array(mp3));
    if (k % 300 === 0) { progres?.(i / n); await new Promise((r) => setTimeout(r, 0)); }
  }
  const fin = enc.flush();
  if (fin.length) morceaux.push(new Uint8Array(fin));
  progres?.(1);
  return { fichier: new Blob(morceaux, { type: 'audio/mpeg' }), duree: Math.round(son.duration) };
}

function lireDuree(fichier) {
  return new Promise((ok) => {
    const a = document.createElement('audio');
    const u = URL.createObjectURL(fichier);
    a.preload = 'metadata';
    a.onloadedmetadata = () => { URL.revokeObjectURL(u); ok(Math.round(a.duration) || null); };
    a.onerror = () => ok(null);
    a.src = u;
    setTimeout(() => ok(null), 8000);
  });
}

// =========================================================
// PROFIL
// =========================================================
async function vueProfil() {
  await chargerProfil();
  const p = etat.profil || {};
  const [{ data: naiss }, { data: lieu }] = await Promise.all([
    sb.from('naissances').select('date_naissance, affichage').eq('profil_id', p.id).maybeSingle(),
    sb.from('localisations').select('pays, ville').eq('profil_id', p.id).maybeSingle()
  ]);
  vue.innerHTML = `
    <div class="profil-tete">
      <div class="photo-profil">
        <a href="#/membre/${etat.session.user.id}" title="Voir mon profil et mes publications">${avatar(p.nom_complet, p.photo_path, 'avatar')}</a>
        <button type="button" class="photo-crayon" id="changer-photo" title="Changer ma photo de profil">📷</button>
      </div>
      <input type="file" id="fichier-photo" accept="image/*" class="cache">
      <div>
        <h1 style="margin:0">${esc(p.nom_complet || 'Membre')}</h1>
        <div class="secteurs-art" data-secteurs="${etat.session.user.id}"></div>
        <div class="doux">${esc(p.telephone || '')}${estAdmin() ? ' · <span style="color:var(--or)">Administrateur</span>' : ''}</div>
      </div>
    </div>
    <div class="menu">
      <a href="#/membre/${etat.session.user.id}"><span>⭐ Mon profil <span class="doux petit">· publications, priorités</span></span></a>
      ${MODE_PLAY && !estAbonne() ? '' : `<a href="#/abonnement">${estAdmin() ? 'Premium · accès complet (administrateur)' : estAbonne() ? `Mon abonnement · jusqu'au ${dateCourte(etat.finAbo)}` : 'S\'abonner'}</a>`}
      <a href="#/pro"><span>Mon profil professionnel <span class="doux petit">· CV pour les recruteurs</span></span></a>
      <a href="#/notifications">Notifications</a>
      <a href="#/bible">📖 Bible <span class="doux petit">· lecture du jour, verset, méditation</span></a>
      <a href="#/messages">Mes messages</a>
      <a href="#/achats">Mes téléchargements</a>
      <a href="#/partenaires">🤝 Nos partenaires <span class="doux petit">· ils soutiennent MongongoWay</span></a>
      <a href="#/artiste">${etat.artiste ? 'Mon espace artiste' : 'Devenir artiste'}</a>
      <a href="#/recruteur">Espace recruteur <span class="doux petit">· trouver des candidats</span></a>
      ${estAdmin() ? '<a href="#/admin"><span>Administration <span class="pastille cache" data-nb-admin></span></span></a>' : ''}
      ${estModerateur() ? '<a href="#/moderation"><span>🛡 Administration B <span class="pastille cache" data-nb-admin></span></span></a>' : ''}
      <a href="#/communions">🏠 Communions de maisonnée <span class="doux petit">· trouver, rejoindre, ouvrir</span></a>
      <a href="#" id="changer-mdp">🔑 Changer mon mot de passe</a>
      <a href="#/sonnerie">🔔 Ma sonnerie d'appel <span class="doux petit">· ${esc(lireSonnerie()?.titre || 'sonnerie par défaut')}</span></a>
      ${MODE_PLAY ? '' : '<a href="#/soutenir">💝 Soutenir les développeurs <span class="doux petit">· don volontaire</span></a>'}
      <a href="#/affaires/mes">Mes annonces <span class="doux petit">· espace Affaires</span></a>
      <a href="#/candidatures">Mes candidatures <span class="doux petit">· dossiers envoyés et reçus</span></a>
      <a href="#/paiements">Mes paiements <span class="doux petit">· demandes Mobile Money</span></a>
      <a href="#/bloques">Membres bloqués <span class="doux petit">· gérer</span></a>
      <a href="#/archives">Mes événements passés <span class="doux petit">· archives et récits</span></a>
      <button id="modif-nom">Modifier mon nom</button>
      <button id="modif-lieu">📍 Pays et ville <span class="doux" id="lieu-actuel">${lieu ? esc(lieu.ville + ', ' + lieu.pays) : 'à renseigner'}</span></button>
      <button id="modif-naissance">Date de naissance <span class="doux" id="naiss-actuelle">${naiss ? esc(dateNaissanceTexte(naiss)) : 'à renseigner'}</span></button>
      <button id="choix-theme">Apparence <span class="doux" id="theme-actuel">${themeActuel() === 'jour' ? '☀ Jour' : '☾ Nuit'}</span></button>
      <button id="installer" class="cache">Installer l'application sur ce téléphone</button>
      <button id="deconnexion" style="color:var(--rouge)">Se déconnecter</button>
    </div>
    <div class="liens-legaux">
      <a href="confidentialite.html" target="_blank" rel="noopener">Confidentialité</a> ·
      <button class="lien-bouton" id="supprimer-compte">Supprimer mon compte</button>
    </div>
    <div class="apropos">
      <img src="icon-192.png" width="40" height="40" alt="" style="border-radius:10px"><br>
      <b style="color:var(--texte)">MongongoWay</b> · version 1.0<br>
      Se rassembler en tant que croyants, louer, travailler et entreprendre ensemble<br>
      Kinshasa, République démocratique du Congo
    </div>`;
  $('#modif-lieu').onclick = () => formulaireLocalisation(lieu, () => vueProfil());
  $('#changer-photo').onclick = () => {
    if (!p.photo_path) return $('#fichier-photo').click();
    ouvrirModale(`<h2 style="margin-top:0">📷 Photo de profil</h2>
      <button class="btn plein" id="ph-nouvelle">🖼 Choisir une nouvelle photo</button>
      <button class="btn secondaire plein" style="margin-top:10px" id="ph-centrer">🎯 Recentrer ma photo actuelle</button>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#ph-nouvelle').onclick = () => { fermerModale(); $('#fichier-photo').click(); };
    $('#ph-centrer').onclick = async () => {
      const f = await recadrerPhoto(urlPhotoProfil(p.photo_path));
      if (!f) return;
      try { if (await changerPhotoProfil(f, true)) vueProfil(); } catch (err) { erreur(err); }
    };
  };
  $('#fichier-photo').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { if (await changerPhotoProfil(f)) vueProfil(); } catch (err) { erreur(err); }
  };
  $('#modif-naissance').onclick = () => formulaireNaissance(naiss, () => vueProfil());

  majAlertesAdmin();
  $('#choix-theme').onclick = () => { basculerTheme(); $('#theme-actuel').textContent = themeActuel() === 'jour' ? '☀ Jour' : '☾ Nuit'; };
  $('#deconnexion').onclick = async () => { audio.pause(); await sb.auth.signOut(); };
  $('#supprimer-compte').onclick = demanderSuppressionCompte;
  $('#modif-nom').onclick = () => {
    ouvrirModale(`
      <h2 style="margin-top:0">Modifier mon nom</h2>
      <input id="nouveau-nom" value="${esc(p.nom_complet || '')}" maxlength="80">
      <button class="btn plein" id="ok-nom">Enregistrer</button>`);
    $('#ok-nom').onclick = async () => {
      const { error } = await sb.from('profils').update({ nom_complet: $('#nouveau-nom').value.trim() }).eq('id', p.id);
      if (error) return erreur(error);
      fermerModale(); toast('Nom mis à jour.'); vueProfil();
    };
  };
  if (window.__installation) {
    const b = $('#installer');
    b.classList.remove('cache');
    b.onclick = async () => { window.__installation.prompt(); window.__installation = null; b.classList.add('cache'); };
  }
}

async function vueAchats() {
  chargement();
  const locaux = await listeHorsLigne();
  let enLigne = [];
  try {
    if (navigator.onLine) {
      const { data, error } = await sb.from('achats')
        .select('cree_le, format, titres(id, titre, genre, pochette_path, audio_path, video_path, duree_sec, artistes(nom_scene))')
        .eq('profil_id', etat.session.user.id).order('cree_le', { ascending: false });
      if (error) throw error;
      const vus = new Set(locaux.map((x) => x.id));
      enLigne = (data || []).map((a) => a.titres).filter((t) => t && !vus.has(t.id) && vus.add(t.id));
    }
  } catch (_) { /* hors connexion : on affiche seulement ce qui est dans l'application */ }

  const titresLocaux = locaux.map((m) => ({
    id: m.id, titre: m.titre || 'Titre', pochette_path: m.pochette_path, duree_sec: m.duree_sec,
    video_largeur: m.video_largeur, video_hauteur: m.video_hauteur,
    artistes: { nom_scene: m.artiste || '' },
    audio_path: m.audio ? 'hors-ligne' : null, video_path: m.video ? 'hors-ligne' : null,
    _audio: m.audio, _video: m.video
  }));

  vue.innerHTML = `
    <h1>Mes téléchargements</h1>
    <p class="doux petit">Ces chansons sont gardées <b>dans MongongoWay</b> et s'écoutent sans internet. Elles sont protégées : pour les faire découvrir, partagez leur lien.</p>
    ${!navigator.onLine ? '<div class="carte petit" style="border-color:var(--or)">📴 Vous êtes hors connexion : vos téléchargements restent disponibles.</div>' : ''}
    <div id="liste-hl" class="liste">${titresLocaux.length ? titresLocaux.map((t) => `
      <div class="ligne-titre ligne-hl" data-id="${t.id}">
        ${imgPochette(t.pochette_path)}
        <div class="lt-infos">
          <div class="lt-titre">${esc(t.titre)}</div>
          <div class="lt-artiste">${esc(t.artistes.nom_scene)}${t.duree_sec ? ' · ' + duree(t.duree_sec) : ''}</div>
          <div class="hl-actions">
            ${t._video ? '<button class="btn secondaire petit" data-clip>▶ Clip</button>' : ''}
            <button class="btn secondaire petit" data-partager>↗ Partager le lien</button>
            <button class="btn secondaire petit" data-retirer>✕ Retirer</button>
          </div>
        </div>
        ${t._audio ? `<button class="lt-play" data-jouer="${t.id}" aria-label="Écouter">▶</button>` : ''}
      </div>`).join('') : '<div class="vide"><span class="grand">⤓</span>Aucune chanson gardée pour l\'écoute sans internet.<br><span class="petit">Ouvrez un titre puis « ⤓ Télécharger ».</span></div>'}</div>
    ${enLigne.length ? `<h2>Achetés, à remettre hors ligne</h2><p class="doux petit">Ouvrez le titre puis « ⤓ Télécharger » pour le garder dans l'application (sans payer à nouveau).</p><div id="liste" class="liste"></div>` : ''}`;

  $$('#liste-hl .ligne-hl').forEach((l) => {
    const t = titresLocaux.find((x) => x.id === l.dataset.id);
    l.onclick = async (e) => {
      if (e.target.closest('[data-jouer]')) {
        etat.file = titresLocaux.filter((x) => x._audio);
        return etat.enCours?.id === t.id ? basculerLecture() : jouer(t);
      }
      if (e.target.closest('[data-clip]')) {
        try {
          const b = await lireHorsLigne(`/hors-ligne-video/${t.id}`);
          if (!b) return toast('Vidéo introuvable.', true);
          audio.pause();
          ouvrirModale(`<h2 style="margin-top:0">${esc(t.titre)}</h2><video class="video-adaptee" src="${URL.createObjectURL(b)}" controls controlslist="nodownload" disablepictureinpicture autoplay playsinline></video><button class="btn secondaire plein" data-fermer>Fermer</button>`);
        } catch (err) { erreur(err); }
        return;
      }
      if (e.target.closest('[data-partager]')) return partagerTitre(t);
      if (e.target.closest('[data-retirer]')) {
        if (!confirm(`Retirer « ${t.titre} » de vos téléchargements ? Vous pourrez le télécharger à nouveau sans payer.`)) return;
        await retirerHorsLigne(t.id);
        toast('Retiré des téléchargements.');
        return vueAchats();
      }
      if (navigator.onLine) location.hash = `#/titre/${t.id}`;
      else toast('Hors connexion : touchez ▶ pour écouter.');
    };
  });
  if (enLigne.length) { etat.file = enLigne; $('#liste').innerHTML = enLigne.map(ligneTitre).join(''); brancherLignes($('#liste')); }
}

// =========================================================
// ADMINISTRATION
// =========================================================
// Listes nominatives (ordre alphabétique) derrière les chiffres de l'administration
// Dernière consultation d'une liste par l'administrateur (« Nouveau » = arrivé depuis). Mémorisée côté serveur,
// et gardée pendant la visite pour que les badges ne disparaissent pas au rafraîchissement.
const vuesAdmin = {};
async function dernierVuAdmin(liste) {
  if (vuesAdmin[liste]) return vuesAdmin[liste];
  const moi = etat.session.user.id;
  const { data } = await sb.from('vues_admin').select('vu_le').eq('profil_id', moi).eq('liste', liste).maybeSingle();
  vuesAdmin[liste] = data?.vu_le ? new Date(data.vu_le) : new Date(Date.now() - 7 * 864e5);
  sb.from('vues_admin').upsert({ profil_id: moi, liste, vu_le: new Date().toISOString() }).then(() => {});
  return vuesAdmin[liste];
}
async function listeNominativeAdmin(genre, artistesValides) {
  const tri = (a, b) => String(a).localeCompare(String(b), 'fr', { sensitivity: 'base' });
  const TYPES_ART = { solo: 'Solo', groupe: 'Groupe', chorale: 'Chorale' };
  let titre = '', lignes = [];
  ouvrirModale('<p class="doux">Chargement…</p>');
  if (genre === 'membres') {
    const { data, error } = await sb.from('profils').select('id, nom_complet, role, photo_path, cree_le').limit(5000);
    if (error) return erreur(error);
    const art = new Map(artistesValides.map((a) => [a.profil_id, a.nom_scene]));
    const vu = await dernierVuAdmin('membres');
    titre = `Membres inscrits (${data.length})`;
    lignes = data.sort((a, b) => tri(a.nom_complet || '', b.nom_complet || '')).map((m) => ({ cle: m.nom_complet || 'Membre', html: `${avatar(m.nom_complet, m.photo_path, undefined, m.id)}<span style="flex:1;min-width:0"><b>${esc(m.nom_complet || 'Membre')}</b>${new Date(m.cree_le) > vu ? ' <span class="badge en_attente">Nouveau</span>' : ''}<div class="doux petit">inscrit le ${dateCourte(m.cree_le)}${art.has(m.id) ? ' · artiste « ' + esc(art.get(m.id)) + ' »' : ''}</div></span>${m.role === 'admin' ? '<span class="badge publie">Admin</span>' : art.has(m.id) ? '<span class="badge">Artiste</span>' : ''}` }));
  } else if (genre === 'artistes') {
    titre = `Artistes (${artistesValides.length})`;
    lignes = [...artistesValides].sort((a, b) => tri(a.nom_scene, b.nom_scene)).map((a) => { const n = (a.titres || []).filter((t) => t.statut === 'publie').length;
      return { cle: a.nom_scene, lien: `#/a/${a.id}`, html: `<span style="flex:1;min-width:0"><b>${esc(a.nom_scene)}</b><div class="doux petit">${TYPES_ART[a.type] || esc(a.type)} · compte ${esc(a.profils?.nom_complet || 'Membre')}</div></span><span class="badge">${n} titre${n > 1 ? 's' : ''}</span>` }; });
  } else if (genre === 'titres') {
    const { data, error } = await sb.from('titres').select('id, titre, album, artistes(nom_scene)').eq('statut', 'publie').limit(5000);
    if (error) return erreur(error);
    titre = `Titres publiés (${data.length})`;
    lignes = data.sort((a, b) => tri(a.titre, b.titre)).map((t) => ({ cle: t.titre, lien: `#/titre/${t.id}`, html: `<span style="flex:1;min-width:0"><b>${esc(t.titre)}</b><div class="doux petit">${esc(t.artistes?.nom_scene || '')}${t.album ? ' · album « ' + esc(t.album) + ' »' : ''}</div></span>` }));
  } else {
    const { data, error } = await sb.rpc('demandes_en_attente_liste');
    if (error) return erreur(error);
    const NOMS = { artiste: 'Artiste', titre: 'Titre', publication: 'Publication', evenement: 'Événement', recit: 'Récit', recruteur: 'Recruteur', annonce: 'Annonce', formule: 'Formule', signalement: 'Signalement', paiement: 'Paiement' };
    titre = `À valider (${(data || []).length})`;
    lignes = (data || []).sort((a, b) => tri(a.libelle, b.libelle)).map((d) => ({ cle: d.libelle, onglet: d.onglet, html: `<span style="flex:1;min-width:0"><b>${esc(d.libelle)}</b><div class="doux petit">${NOMS[d.genre] || esc(d.genre)} · ${momentPrecis(d.cree_le)}</div></span><span class="doux">›</span>` }));
  }
  ouvrirModale(`
    <h2 style="margin-top:0">${titre}</h2>
    <p class="doux petit">Classés par ordre alphabétique.</p>
    ${lignes.length > 8 ? '<input id="filtre-liste" placeholder="🔎 Rechercher un nom…" style="margin-bottom:10px">' : ''}
    <div id="liste-nominative" class="liste-nominative">${lignes.map((l, i) => `<${l.lien || l.onglet ? 'button' : 'div'} class="ligne-priorite" data-i="${i}" data-cle="${esc(String(l.cle).toLowerCase())}">${l.html}</${l.lien || l.onglet ? 'button' : 'div'}>`).join('') || '<p class="doux petit">Aucun élément.</p>'}</div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  $('#filtre-liste')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    $$('#liste-nominative [data-cle]').forEach((x) => { x.style.display = x.dataset.cle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q) ? '' : 'none'; });
  });
  $('#liste-nominative').onclick = (e) => {
    const x = e.target.closest('[data-i]'); if (!x) return;
    const l = lignes[Number(x.dataset.i)];
    if (l.lien) { fermerModale(); location.hash = l.lien; }
    else if (l.onglet) { fermerModale(); vueAdmin(l.onglet); }
  };
}
// ---------- Qui est en ligne + historique des connexions (administrateur) ----------
function dureeSeance(debut, fin) {
  const min = Math.max(1, Math.round((new Date(fin) - new Date(debut)) / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), r = min % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}
const heureCourte = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
async function fenetreEnLigne() {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('membres_en_ligne');
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [], moi = etat.session?.user.id;
  ouvrirModale(`
    <h2 style="margin-top:0"><span class="en-ligne">●</span> En ligne maintenant (${l.length})</h2>
    <p class="doux petit">Personnes actives dans l'application depuis moins de 3 minutes. Touchez un nom pour voir son historique.</p>
    <div class="liste-nominative" id="liste-en-ligne">${l.map((m) => `
      <button class="ligne-priorite" data-hist="${m.id}">${avatar(m.nom_complet, m.photo_path)}
        <span style="flex:1;min-width:0"><b>${esc(m.nom_complet || 'Sans nom')}</b>${m.id === moi ? ' <span class="doux petit">(vous)</span>' : ''}
          <div class="doux petit">${m.role === 'admin' ? 'Administrateur' : m.nom_artiste ? 'Artiste « ' + esc(m.nom_artiste) + ' »' : 'Croyant'}${m.en_ligne_depuis ? ' · connecté depuis ' + heureCourte(m.en_ligne_depuis) + ' (' + dureeSeance(m.en_ligne_depuis, m.vu_le) + ')' : ''}</div></span>
        <span class="doux">›</span></button>`).join('') || '<p class="doux petit">Personne n\'est en ligne en ce moment.</p>'}</div>
    <button class="btn plein" style="margin-top:12px" id="btn-hist-tous">🕘 Historique des connexions (7 derniers jours)</button>
    ${estAdmin() ? '<button class="btn plein" style="margin-top:10px" id="btn-temps">⏱ Temps passé dans l\'application (classement)</button>' : ''}
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
  $('#liste-en-ligne').onclick = (e) => { const b = e.target.closest('[data-hist]'); if (b) fenetreHistorique(b.dataset.hist, l.find((x) => x.id === b.dataset.hist)?.nom_complet); };
  $('#btn-hist-tous').onclick = () => fenetreHistorique(null);
  $('#btn-temps')?.addEventListener('click', () => fenetreTempsPasse(30));
}
// Temps cumulé de toutes les connexions de chaque personne, du plus grand au plus petit
const dureeCumul = (sec) => { const m = Math.round(sec / 60); if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`; };
async function fenetreTempsPasse(jours = 30) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('temps_connexion', { p_jours: jours });
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [];
  const total = l.reduce((t, x) => t + Number(x.secondes || 0), 0);
  const max = Math.max(1, ...l.map((x) => Number(x.secondes || 0)));
  ouvrirModale(`
    <h2 style="margin-top:0">⏱ Temps passé dans l'application</h2>
    <div class="choix-periode">${[1, 7, 30, 90, 365].map((n) => `<button data-j="${n}" class="${n === jours ? 'actif' : ''}">${n === 1 ? '24 h' : n === 365 ? '1 an' : n + ' j'}</button>`).join('')}</div>
    <p class="doux petit">${l.length} personne${l.length > 1 ? 's' : ''} · ${dureeCumul(total)} au total · cumul de toutes les connexions, du plus grand au plus petit.</p>
    ${l.length > 8 ? '<input id="filtre-temps" placeholder="🔎 Rechercher un nom…" style="margin-bottom:10px">' : ''}
    <div class="liste-nominative" id="liste-temps">${l.map((x, i) => `
      <button class="ligne-priorite" data-p="${x.profil_id}" data-cle="${esc(sansAccent(x.nom_complet))}">
        <span class="rang-temps">${i + 1}</span>
        <span style="flex:1;min-width:0"><b>${esc(x.nom_complet || 'Sans nom')}</b>
          <div class="doux petit">${x.nb_connexions} connexion${x.nb_connexions > 1 ? 's' : ''} · dernière ${momentPrecis(x.derniere)}</div>
          <div class="jauge"><span style="width:${Math.max(2, Math.round(100 * x.secondes / max))}%"></span></div></span>
        <span class="duree-temps">${dureeCumul(x.secondes)}</span></button>`).join('') || '<p class="doux petit">Aucune connexion sur cette période.</p>'}</div>
    <button class="btn secondaire plein" style="margin-top:12px" id="temps-retour">‹ Retour à « En ligne »</button>`);
  $$('.choix-periode [data-j]').forEach((b) => b.onclick = () => fenetreTempsPasse(+b.dataset.j));
  $('#filtre-temps')?.addEventListener('input', (e) => { const q = sansAccent(e.target.value.trim()); $$('#liste-temps [data-cle]').forEach((x) => { x.style.display = x.dataset.cle.includes(q) ? '' : 'none'; }); });
  $('#liste-temps').onclick = (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const nom = l.find((x) => x.profil_id === b.dataset.p)?.nom_complet;
    // Un membre : sa fiche d'activités ; soi-même : l'historique de ses connexions (on n'apparaît pas dans les activités)
    if (b.dataset.p === etat.session?.user.id) fenetreHistorique(b.dataset.p, nom, Math.min(Math.max(jours, 7), 120));
    else fenetreActivitesMembre(b.dataset.p, nom, jours);
  };
  $('#temps-retour').onclick = () => fenetreEnLigne();
}
// Fiche « Activités de … » d'un membre, sur la période choisie dans le classement
async function fenetreActivitesMembre(profilId, nom, jours = 30) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('activites_membres', { p_jours: jours });
  if (error) { fermerModale(); return erreur(error); }
  const a = (data || []).find((x) => x.profil_id === profilId);
  const periode = jours === 1 ? 'les dernières 24 h' : jours === 365 ? 'la dernière année' : `les ${jours} derniers jours`;
  const tuile = (ico, n, libelle, valeur = n) => `<div class="tuile-act ${Number(valeur) ? '' : 'zero'}"><span>${ico}</span><b>${n}</b><small>${libelle}</small></div>`;
  const pl = (n, un, plusieurs) => (Number(n) > 1 ? plusieurs : un);
  ouvrirModale(`
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px">${avatar(nom || a?.nom_complet, a?.photo_path)}
      <div style="min-width:0"><h2 style="margin:0">Activités de ${esc(nom || a?.nom_complet || 'ce membre')}</h2>
      <div class="doux petit">${a?.ville ? esc(a.ville) + ' · ' : ''}dernière visite ${a?.derniere_connexion ? momentPrecis(a.derniere_connexion) : '—'}${a?.source ? (a.source === 'play' ? ' · 📱 application' : ' · 🌐 site web') : ''}</div></div></div>
    <div class="choix-periode">${[1, 7, 30, 90, 365].map((n) => `<button data-j="${n}" class="${n === jours ? 'actif' : ''}">${n === 1 ? '24 h' : n === 365 ? '1 an' : n + ' j'}</button>`).join('')}</div>
    ${a ? `<p class="doux petit">Sur ${periode}.</p>
    <div class="grille-act">
      ${tuile('🔑', a.connexions, pl(a.connexions, 'connexion', 'connexions'))}
      ${tuile('⏱', dureeCumul(Number(a.minutes) * 60), 'passé dans l\'appli', a.minutes)}
      ${tuile('🎵', a.chansons, pl(a.chansons, 'chanson écoutée', 'chansons écoutées'))}
      ${tuile('🎙', a.enseignements, pl(a.enseignements, 'enseignement écouté', 'enseignements écoutés'))}
      ${tuile('📝', a.publications, pl(a.publications, 'publication', 'publications'))}
      ${tuile('💬', a.commentaires, pl(a.commentaires, 'commentaire', 'commentaires'))}
      ${tuile('♥', a.jaime, '« j\'aime » donnés')}
      ${tuile('✉', a.messages, pl(a.messages, 'message envoyé', 'messages envoyés'))}
      ${tuile('📞', a.appels, pl(a.appels, 'appel passé', 'appels passés'))}
      ${tuile('📖', a.lectures_bible, pl(a.lectures_bible, 'lecture du jour', 'lectures du jour'))}
      ${tuile('📅', a.plans_lus, pl(a.plans_lus, 'jour de programme lu', 'jours de programme lus'))}
    </div>
    <p class="doux petit" style="margin-top:8px">Messages : seulement le nombre envoyé, jamais leur contenu.</p>` : '<p class="doux">Aucune donnée pour ce membre.</p>'}
    <div class="boutons" style="margin-top:10px"><button class="btn secondaire petit" id="act-connexions">🕘 Ses connexions</button><a class="btn secondaire petit" href="#/membre/${profilId}" data-fermer>👤 Son profil</a></div>
    <button class="btn secondaire plein" style="margin-top:12px" id="act-retour">‹ Retour au classement</button>`);
  $$('.choix-periode [data-j]').forEach((b) => b.onclick = () => fenetreActivitesMembre(profilId, nom, +b.dataset.j));
  $('#act-connexions').onclick = () => fenetreHistorique(profilId, nom, Math.min(Math.max(jours, 7), 120));
  $('#act-retour').onclick = () => fenetreTempsPasse(jours);
}
async function fenetreHistorique(profilId, nom, jours = profilId ? 30 : 7) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('historique_connexions', { p_profil: profilId, p_jours: jours });
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [];
  const parJour = new Map();
  l.forEach((c) => { const k = new Date(c.debut).toDateString(); if (!parJour.has(k)) parJour.set(k, []); parJour.get(k).push(c); });
  const titreJour = (k) => { const d = new Date(k), auj = new Date().toDateString(), hier = new Date(Date.now() - 864e5).toDateString();
    return k === auj ? 'Aujourd\'hui' : k === hier ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const nbPers = new Set(l.map((c) => c.profil_id)).size;
  ouvrirModale(`
    <h2 style="margin-top:0">🕘 ${profilId ? 'Connexions de ' + esc(nom || 'ce membre') : 'Historique des connexions'}</h2>
    <p class="doux petit">${jours} derniers jours · ${l.length} connexion${l.length > 1 ? 's' : ''}${profilId ? '' : ' · ' + nbPers + ' personne' + (nbPers > 1 ? 's' : '')}. Une connexion = une période d'utilisation sans pause de plus de 5 minutes.</p>
    ${!profilId && l.length > 8 ? '<input id="filtre-hist" placeholder="🔎 Rechercher un nom…" style="margin-bottom:10px">' : ''}
    <div class="liste-nominative" id="liste-hist">${[...parJour].map(([k, cs]) => `
      <h3 class="jour-hist">${titreJour(k)}</h3>
      ${cs.map((c) => `<${profilId ? 'div' : 'button'} class="ligne-priorite" data-p="${c.profil_id}" data-cle="${esc(sansAccent(c.nom_complet))}">
        <span style="flex:1;min-width:0">${profilId ? '' : `<b>${esc(c.nom_complet || 'Sans nom')}</b>`}
          <div class="${profilId ? '' : 'doux petit'}">${heureCourte(c.debut)} → ${estEnLigne(c.fin) ? '<span class="en-ligne">en ligne</span>' : heureCourte(c.fin)} · ${dureeSeance(c.debut, c.fin)}</div></span>
        ${profilId ? '' : '<span class="doux">›</span>'}</${profilId ? 'div' : 'button'}>`).join('')}`).join('') || '<p class="doux petit">Aucune connexion enregistrée sur cette période.</p>'}</div>
    ${profilId && jours < 120 ? '<button class="btn secondaire plein" style="margin-top:12px" id="hist-plus">Voir 120 jours</button>' : ''}
    <button class="btn secondaire plein" style="margin-top:10px" id="hist-retour">‹ Retour à « En ligne »</button>`);
  $('#filtre-hist')?.addEventListener('input', (e) => {
    const q = sansAccent(e.target.value.trim());
    $$('#liste-hist [data-cle]').forEach((x) => { x.style.display = x.dataset.cle.includes(q) ? '' : 'none'; });
  });
  if (!profilId) $('#liste-hist').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) fenetreHistorique(b.dataset.p, l.find((c) => c.profil_id === b.dataset.p)?.nom_complet); };
  $('#hist-plus')?.addEventListener('click', () => fenetreHistorique(profilId, nom, 120));
  $('#hist-retour').onclick = () => fenetreEnLigne();
}
// ---------- Fréquentation : inscriptions et connexions jour par jour (administrateur) ----------
async function fenetreFrequentation(jours = 30) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const [{ data: parJour, error: e1 }, { data: tot, error: e2 }] = await Promise.all([
    sb.rpc('statistiques_frequentation', { p_jours: jours }),
    sb.rpc('totaux_frequentation', { p_jours: jours })
  ]);
  if (e1 || e2) { fermerModale(); return erreur(e1 || e2); }
  const l = parJour || [], t = (tot || [])[0] || {};
  const max = Math.max(1, ...l.map((x) => x.personnes), ...l.map((x) => x.inscriptions));
  const nomJour = (d) => { const j = new Date(d + 'T12:00:00'), auj = new Date();
    const k = j.toDateString(); if (k === auj.toDateString()) return 'Aujourd\'hui'; if (k === new Date(Date.now() - 864e5).toDateString()) return 'Hier';
    return j.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); };
  const graph = [...l].reverse();
  // Moyenne calculée depuis le premier jour où quelqu'un est venu (le suivi des connexions a commencé le 2 déc. 2026)
  const iPremier = l.map((x) => x.personnes > 0).lastIndexOf(true);
  const jActifs = l.slice(0, iPremier + 1);
  const moyenne = jActifs.length ? (jActifs.reduce((a, x) => a + x.personnes, 0) / jActifs.length) : 0;
  ouvrirModale(`
    <h2 style="margin-top:0">📈 Fréquentation de MongongoWay</h2>
    <div class="choix-periode">${[7, 30, 90].map((n) => `<button data-j="${n}" class="${n === jours ? 'actif' : ''}">${n} jours</button>`).join('')}</div>
    <div class="freq-totaux">
      <div><b>${t.inscriptions ?? 0}</b><span>nouvelles inscriptions</span></div>
      <div><b>${t.personnes ?? 0}</b><span>personnes venues</span></div>
      <div><b>${moyenne.toFixed(1).replace('.', ',')}</b><span>personnes par jour (moyenne)</span></div>
      <div><b>${t.connexions ?? 0}</b><span>connexions</span></div>
    </div>
    <p class="doux petit" style="margin:4px 0 10px"><button class="lien-bouton" id="noms-play">📱 Application Google Play : <b>${t.personnes_play ?? 0}</b> personne${(t.personnes_play ?? 0) > 1 ? 's' : ''} ›</button> · <button class="lien-bouton" id="noms-web">🌐 Site web : <b>${t.personnes_web ?? 0}</b> ›</button> · ${t.membres_total ?? 0} membres inscrits au total.</p>
    <div class="freq-graph" title="Barres dorées : personnes venues · barres vertes : inscriptions">${graph.map((x) => `
      <div class="freq-col" title="${esc(nomJour(x.jour))} : ${x.personnes} personne(s), ${x.inscriptions} inscription(s)">
        <span class="freq-b-pers" style="height:${Math.round(100 * x.personnes / max)}%"></span>
        <span class="freq-b-ins" style="height:${Math.round(100 * x.inscriptions / max)}%"></span></div>`).join('')}</div>
    <p class="doux petit freq-legende"><span class="freq-pt or"></span> personnes venues &nbsp; <span class="freq-pt vert"></span> inscriptions</p>
    <div class="liste-nominative">
      <div class="freq-ligne freq-entete"><span>Jour</span><span>Inscr.</span><span>Personnes</span><span>📱 Play</span><span>Connex.</span></div>
      ${l.map((x) => `<${x.personnes ? `button data-jour="${x.jour}"` : 'div'} class="freq-ligne${x.personnes ? ' cliquable' : ''}"><span>${esc(nomJour(x.jour))}${x.personnes ? ' ›' : ''}</span><span>${x.inscriptions || '·'}</span><span><b>${x.personnes || '·'}</b></span><span>${x.personnes_play || '·'}</span><span>${x.connexions || '·'}</span></${x.personnes ? 'button' : 'div'}>`).join('')}
    </div>
    <p class="doux petit">Touchez un jour pour lire les noms des personnes venues.</p>
    <p class="doux petit" style="margin-top:10px">Une personne venue plusieurs fois dans la journée compte une seule fois. « Play » = personnes ayant ouvert l'application installée depuis Google Play (comptée à partir d'aujourd'hui). Les visiteurs qui n'ont pas encore de compte ne sont pas comptés ici : voir la Play Console.</p>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
  $$('.choix-periode [data-j]').forEach((b) => b.onclick = () => fenetreFrequentation(+b.dataset.j));
  const jourKin = (decalage) => new Date(Date.now() + 3600e3 - decalage * 864e5).toISOString().slice(0, 10);   // date à Kinshasa (UTC+1)
  const retour = () => fenetreFrequentation(jours);
  $$('[data-jour]').forEach((b) => b.onclick = () => fenetreNomsVenus(b.dataset.jour, b.dataset.jour, nomJour(b.dataset.jour), null, retour));
  $('#noms-play').onclick = () => fenetreNomsVenus(jourKin(jours - 1), jourKin(0), `${jours} derniers jours`, 'play', retour);
  $('#noms-web').onclick = () => fenetreNomsVenus(jourKin(jours - 1), jourKin(0), `${jours} derniers jours`, 'web', retour);
}
// Noms des personnes venues (un jour ou une période), avec 📱 Play Store ou 🌐 Web
async function fenetreNomsVenus(debut, fin, libelle, filtre, retour) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('personnes_venues', { p_debut: debut, p_fin: fin });
  if (error) { fermerModale(); return erreur(error); }
  let l = data || [];
  if (filtre === 'play') l = l.filter((x) => x.play); else if (filtre === 'web') l = l.filter((x) => x.web);
  const nPlay = l.filter((x) => x.play).length, nWeb = l.filter((x) => x.web).length;
  const etiquettes = (x) => `${x.play ? '<span class="badge-source play">📱 Play Store</span>' : ''}${x.web ? '<span class="badge-source web">🌐 Web</span>' : ''}${!x.play && !x.web ? '<span class="badge-source">origine inconnue</span>' : ''}`;
  const nouveau = (x) => x.inscrit_le && new Date(x.inscrit_le).toISOString().slice(0, 10) >= debut ? ' <span class="badge publie">nouvel inscrit</span>' : '';
  ouvrirModale(`
    <h2 style="margin-top:0">${filtre === 'play' ? '📱 Venus par l\'application Play Store' : filtre === 'web' ? '🌐 Venus par le site web' : '👥 Personnes venues'}</h2>
    <p class="doux petit">${esc(libelle)} · <b>${l.length}</b> personne${l.length > 1 ? 's' : ''}${filtre ? '' : ` · 📱 ${nPlay} par Play Store · 🌐 ${nWeb} par le web`}</p>
    <div class="liste-nominative" id="liste-venus">${l.map((x) => `
      <button class="ligne-priorite" data-p="${x.profil_id}">${avatar(x.nom_complet, x.photo_path)}
        <span style="flex:1;min-width:0"><b>${esc(x.nom_complet || 'Sans nom')}</b>${nouveau(x)}
          <div class="doux petit">${etiquettes(x)} · ${x.connexions} connexion${x.connexions > 1 ? 's' : ''} · dernière ${momentPrecis(x.derniere)}</div></span>
        <span class="doux">›</span></button>`).join('') || '<p class="doux petit">Personne sur cette période.</p>'}</div>
    <button class="btn secondaire plein" style="margin-top:12px" id="venus-retour">‹ Retour</button>`);
  $('#liste-venus').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) fenetreHistorique(b.dataset.p, l.find((x) => x.profil_id === b.dataset.p)?.nom_complet); };
  $('#venus-retour').onclick = () => (retour ? retour() : fermerModale());
}
// ---------- Administration : activités de chaque membre (sans l'administrateur) ----------
const COLONNES_ACTIVITE = [
  ['derniere_connexion', 'Dernière visite'], ['connexions', 'Connexions'], ['minutes', 'Temps'], ['chansons', '🎵 Chansons'],
  ['enseignements', '🎙 Enseign.'], ['publications', '📝 Publications'], ['commentaires', '💬 Comment.'], ['jaime', '♥ J\'aime'],
  ['messages', '✉ Messages'], ['appels', '📞 Appels'], ['lectures_bible', '📖 Bible'], ['plans_lus', '📅 Plans']];
const COLONNES_JOUR = [
  ['heures', 'Heures'], ['minutes', 'Temps'], ['connexions', 'Connexions'], ['chansons', '🎵 Chansons'], ['enseignements', '🎙 Enseign.'],
  ['publications', '📝 Publications'], ['flammes', '🔥 Flammes'], ['commentaires', '💬 Comment.'], ['jaime', '♥ J\'aime'],
  ['messages', '✉ Messages'], ['appels', '📞 Appels'], ['lectures_bible', '📖 Bible'], ['plans_lus', '📅 Plans']];
const activitesEtat = { jours: 7, tri: 'connexions', desc: true, jour: null };   // jour : 'AAAA-MM-JJ' quand on regarde un jour précis
const jourKinshasa = (decalage = 0) => new Date(Date.now() + 3600e3 - decalage * 864e5).toISOString().slice(0, 10);
const decalerJour = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const libelleJour = (j) => j === jourKinshasa() ? 'Aujourd\'hui' : j === jourKinshasa(1) ? 'Hier'
  : new Date(j + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
function depuisLe(d) {
  if (!d) return '—';
  const min = Math.round((Date.now() - new Date(d)) / 60000);
  if (min < 2) return 'à l\'instant';
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.round(min / 60)} h`;
  const j = Math.round(min / 1440);
  return j === 1 ? 'hier' : `il y a ${j} j`;
}
const dureeTexte = (m) => (!m ? '—' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`);
// 🏆 Classement des membres selon ce qu'ils publient (vous et votre page Theway-music n'y figurez pas)
const COLONNES_CLASSEMENT = [['total', 'Total'], ['publications', '📝 Publications'], ['evenements', '📅 Événements'], ['directs', '🔴 Directs'],
  ['flammes', '🔥 Flammes'], ['offres_emploi', '🧑‍💼 Offres d\'emploi'], ['appels_offres', '📢 Appels d\'offres'], ['autres_annonces', '🛒 Autres annonces'],
  ['annonces_communion', '🏠 Annonces communion'], ['chansons', '🎵 Chansons']];
const classementEtat = { jours: 30, tri: 'total' };
async function ongletClassementAdmin(zone) {
  zone.innerHTML = '<div class="vide">Chargement du classement…</div>';
  const { data, error } = await sb.rpc('classement_contributeurs', { p_jours: classementEtat.jours });
  if (error) { zone.innerHTML = ''; return erreur(error); }
  const tri = classementEtat.tri;
  const lignes = (data || []).filter((l) => l.profil_id !== '9cb22db2-35ad-4f2a-b50d-d817274886be')   // Theway-music = vous
    .sort((a, b) => Number(b[tri]) - Number(a[tri]) || Number(b.total) - Number(a.total) || (a.nom_complet || '').localeCompare(b.nom_complet || ''));
  const actifs = lignes.filter((l) => Number(l[tri]) > 0);
  const medaille = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  const periodes = [[7, '7 jours'], [30, '30 jours'], [90, '3 mois'], [0, 'Depuis le début']];
  zone.innerHTML = `
    <div class="boutons" style="margin:0 0 8px">${periodes.map(([j, t]) => `<button class="btn ${j === classementEtat.jours ? '' : 'secondaire'} petit" data-cl-periode="${j}">${t}</button>`).join('')}</div>
    <p class="doux petit" style="margin:0 0 8px">Classés par <b>${COLONNES_CLASSEMENT.find((c) => c[0] === tri)[1]}</b>. Touchez un titre de colonne pour classer autrement. Seul ce qui est publié compte (pas ce qui attend la validation). Vous n'y figurez pas.</p>
    ${actifs.length ? `<div class="podium">${actifs.slice(0, 3).map((l, i) => `<a href="#/membre/${l.profil_id}" class="podium-place p${i + 1}">${avatar(l.nom_complet, l.photo_path)}<span class="podium-med">${medaille(i)}</span><b>${esc(l.nom_complet || 'Membre')}</b><span class="doux petit">${l[tri]} ${tri === 'total' ? 'contenus' : ''}</span></a>`).join('')}</div>` : ''}
    <div class="tableau-activites"><table>
      <thead><tr><th>#</th><th>Membre</th>${COLONNES_CLASSEMENT.map(([c, t]) => `<th data-cl-tri="${c}" class="${c === tri ? 'trie' : ''}">${t}${c === tri ? ' ▼' : ''}</th>`).join('')}</tr></thead>
      <tbody>${lignes.map((l, i) => `<tr class="${Number(l[tri]) > 0 ? '' : 'inactif'}"><td>${Number(l[tri]) > 0 ? medaille(i) : ''}</td>
        <th><a href="#/membre/${l.profil_id}">${avatar(l.nom_complet, l.photo_path)}<span><b>${esc(l.nom_complet || 'Membre')}</b></span></a></th>
        ${COLONNES_CLASSEMENT.map(([c]) => `<td>${Number(l[c]) ? (c === 'total' ? `<b>${l[c]}</b>` : l[c]) : '<span class="doux">·</span>'}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  $$('[data-cl-periode]', zone).forEach((b) => b.onclick = () => { classementEtat.jours = Number(b.dataset.clPeriode); ongletClassementAdmin(zone); });
  $$('[data-cl-tri]', zone).forEach((b) => b.onclick = () => { classementEtat.tri = b.dataset.clTri; ongletClassementAdmin(zone); });
}
async function ongletActivitesAdmin(zone) {
  zone.innerHTML = '<div class="vide">Chargement des activités…</div>';
  const unJour = !!activitesEtat.jour, COLS = unJour ? COLONNES_JOUR : COLONNES_ACTIVITE;
  const { data, error } = unJour ? await sb.rpc('activites_du_jour', { p_jour: activitesEtat.jour }) : await sb.rpc('activites_membres', { p_jours: activitesEtat.jours });
  if (error) { zone.innerHTML = '<div class="vide">Impossible de charger les activités.</div>'; return erreur(error); }
  const lignes = (data || []).slice();
  const { tri, desc } = activitesEtat;
  lignes.sort((a, b) => {
    const x = tri === 'nom_complet' ? (a.nom_complet || '').localeCompare(b.nom_complet || '') : tri === 'derniere_connexion'
      ? (new Date(a.derniere_connexion || 0) - new Date(b.derniere_connexion || 0)) : tri === 'heures'
      ? (new Date(a.premiere || 0) - new Date(b.premiere || 0)) : (Number(a[tri]) || 0) - (Number(b[tri]) || 0);
    return desc ? -x : x;
  });
  const actifs = lignes.filter((l) => Number(l.connexions) > 0).length;
  const periodes = [[1, 'Aujourd\'hui'], [7, '7 jours'], [30, '30 jours'], [90, '3 mois']];
  const fleche = (c) => (c === tri ? (desc ? ' ▼' : ' ▲') : '');
  const val = (l, c) => c === 'heures' ? (l.premiere ? `${heureCourte(l.premiere)} → ${heureCourte(l.derniere)}${l.source ? ` <span class="doux petit">${l.source === 'play' ? '📱' : '🌐'}</span>` : ''}` : '<span class="doux">·</span>')
    : c === 'derniere_connexion' ? `${depuisLe(l.derniere_connexion)}${l.source ? ` <span class="doux petit">${l.source === 'play' ? '📱' : '🌐'}</span>` : ''}`
    : c === 'minutes' ? dureeTexte(Number(l.minutes)) : (Number(l[c]) || '<span class="doux">·</span>');
  zone.innerHTML = `
    <div class="boutons" style="margin:0 0 8px">${periodes.map(([j, t]) => `<button class="btn ${!unJour && j === activitesEtat.jours ? '' : 'secondaire'} petit" data-periode="${j}">${t}</button>`).join('')}
      <button class="btn ${unJour ? '' : 'secondaire'} petit" id="act-jour">📅 Jour par jour</button></div>
    ${unJour ? `<div class="act-nav-jour"><button class="btn secondaire petit" id="act-prec">‹</button>
      <label><b>${esc(libelleJour(activitesEtat.jour))}</b><input type="date" id="act-date" value="${activitesEtat.jour}" max="${jourKinshasa()}"></label>
      <button class="btn secondaire petit" id="act-suiv" ${activitesEtat.jour >= jourKinshasa() ? 'disabled' : ''}>›</button></div>
      <div class="freq-totaux act-totaux">
        <div><b>${actifs}</b><span>membres venus</span></div>
        <div><b>${dureeTexte(lignes.reduce((n, l) => n + Number(l.minutes || 0), 0))}</b><span>temps total</span></div>
        <div><b>${actifs ? dureeTexte(Math.round(lignes.reduce((n, l) => n + Number(l.minutes || 0), 0) / actifs)) : '—'}</b><span>par personne</span></div>
        <div><b>${lignes.filter((l) => l.source === 'play').length}</b><span>📱 par Play Store</span></div>
      </div>` : ''}
    <p class="doux petit" style="margin:0 0 8px"><b>${actifs}</b> membre${actifs > 1 ? 's' : ''} actif${actifs > 1 ? 's' : ''} sur ${lignes.length} · ${unJour ? '' : 'période : ' + periodes.find((p) => p[0] === activitesEtat.jours)[1].toLowerCase() + ' · '}vous n'apparaissez pas dans ce tableau. Touchez un titre de colonne pour trier, <b>un nom pour voir son activité jour par jour</b>.</p>
    <div class="tableau-activites"><table>
      <thead><tr><th data-tri="nom_complet">Membre${fleche('nom_complet')}</th>${COLS.map(([c, t]) => `<th data-tri="${c}">${t}${fleche(c)}</th>`).join('')}</tr></thead>
      <tbody>${lignes.map((l) => `<tr class="${Number(l.connexions) ? '' : 'inactif'}">
        <th><a href="#/membre/${l.profil_id}" data-journal="${l.profil_id}">${avatar(l.nom_complet, l.photo_path)}<span><b>${esc(l.nom_complet || 'Membre')}</b>${l.ville ? `<small>${esc(l.ville)}</small>` : ''}</span></a></th>
        ${COLS.map(([c]) => `<td>${val(l, c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="doux petit" style="margin-top:8px">Messages : seulement le nombre envoyé, jamais leur contenu. Chansons et enseignements : nombre de titres différents écoutés sur la période.</p>`;
  $$('[data-periode]', zone).forEach((b) => b.onclick = () => { activitesEtat.jours = Number(b.dataset.periode); activitesEtat.jour = null; if (activitesEtat.tri === 'heures' || activitesEtat.tri === 'flammes') activitesEtat.tri = 'connexions'; ongletActivitesAdmin(zone); });
  const allerJour = (j) => { activitesEtat.jour = j > jourKinshasa() ? jourKinshasa() : j; if (activitesEtat.tri === 'derniere_connexion') activitesEtat.tri = 'minutes'; ongletActivitesAdmin(zone); };
  $('#act-jour', zone).onclick = () => allerJour(activitesEtat.jour || jourKinshasa());
  $('#act-prec', zone)?.addEventListener('click', () => allerJour(decalerJour(activitesEtat.jour, -1)));
  $('#act-suiv', zone)?.addEventListener('click', () => allerJour(decalerJour(activitesEtat.jour, 1)));
  $('#act-date', zone)?.addEventListener('change', (e) => e.target.value && allerJour(e.target.value));
  $$('[data-journal]', zone).forEach((a) => a.onclick = (e) => { e.preventDefault(); const l = lignes.find((x) => x.profil_id === a.dataset.journal); journalMembre(l.profil_id, l.nom_complet, l.photo_path); });
  $$('th[data-tri]', zone).forEach((th) => th.onclick = () => {
    if (activitesEtat.tri === th.dataset.tri) activitesEtat.desc = !activitesEtat.desc;
    else { activitesEtat.tri = th.dataset.tri; activitesEtat.desc = th.dataset.tri !== 'nom_complet'; }
    ongletActivitesAdmin(zone);
  });
}

// Activité d'un membre jour par jour (temps passé, heures, ce qu'il a fait)
async function journalMembre(id, nom, photo, jours = 14) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('activites_membre_jours', { p_profil: id, p_jours: jours });
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [], venus = l.filter((x) => Number(x.connexions) > 0);
  const total = l.reduce((n, x) => n + Number(x.minutes || 0), 0);
  const faits = (x) => [['chansons', '🎵', 'chanson'], ['enseignements', '🎙', 'enseignement'], ['publications', '📝', 'publication'], ['flammes', '🔥', 'flamme'],
    ['commentaires', '💬', 'commentaire'], ['jaime', '♥', 'j\'aime'], ['messages', '✉', 'message'], ['appels', '📞', 'appel'], ['lectures_bible', '📖', 'lecture biblique'], ['plans_lus', '📅', 'jour de plan']]
    .filter(([c]) => Number(x[c]) > 0).map(([c, i, t]) => `<span class="act-puce">${i} ${x[c]} ${t}${Number(x[c]) > 1 && !t.endsWith('s') && t !== 'j\'aime' ? 's' : ''}</span>`).join('');
  ouvrirModale(`
    <div style="display:flex;align-items:center;gap:10px">${avatar(nom, photo)}<div><h2 style="margin:0">${esc(nom || 'Membre')}</h2><a class="petit" href="#/membre/${id}">Voir le profil ›</a></div></div>
    <div class="freq-totaux act-totaux" style="margin-top:10px">
      <div><b>${venus.length}/${l.length}</b><span>jours venus</span></div>
      <div><b>${dureeTexte(total)}</b><span>temps total</span></div>
      <div><b>${venus.length ? dureeTexte(Math.round(total / venus.length)) : '—'}</b><span>par jour venu</span></div>
    </div>
    <div class="liste-nominative act-journal">${l.map((x) => `
      <div class="act-jour ${Number(x.connexions) ? '' : 'absent'}">
        <div class="act-jour-tete"><b>${esc(libelleJour(x.jour))}</b>${Number(x.connexions)
          ? `<span>${heureCourte(x.premiere)} → ${heureCourte(x.derniere)} · <b>${dureeTexte(Number(x.minutes)) === '—' ? '< 1 min' : dureeTexte(Number(x.minutes))}</b> · ${x.connexions} connexion${x.connexions > 1 ? 's' : ''}${x.source ? ` ${x.source === 'play' ? '📱' : '🌐'}` : ''}</span>`
          : '<span class="doux">pas venu</span>'}</div>
        ${faits(x) ? `<div class="act-puces">${faits(x)}</div>` : ''}
      </div>`).join('')}</div>
    <p class="doux petit">📱 Play Store · 🌐 site web. Messages : seulement le nombre, jamais le contenu.</p>
    ${jours < 30 ? '<button class="btn secondaire plein" id="jm-plus">Voir 30 jours</button>' : ''}
    <button class="btn secondaire plein" style="margin-top:8px" data-fermer>Fermer</button>`);
  $('#jm-plus')?.addEventListener('click', () => journalMembre(id, nom, photo, 30));
}

// ---------- Administration : partenaires ----------
function statutPartenaire(p) {
  const auj = dateKin();
  if (!p.actif) return { txt: 'Désactivé', cls: 'refuse' };
  if (p.debut > auj) return { txt: 'À venir', cls: 'en_attente_paiement' };
  if (p.fin < auj) return { txt: 'Terminé', cls: 'brouillon' };
  return { txt: 'En ligne', cls: 'publie' };
}
// 🖥 Surveillance des outils : capacités Supabase, appels, santé des tâches, échéances et alertes
const octets = (n) => { n = Number(n) || 0; return n >= 1073741824 ? (n / 1073741824).toFixed(2).replace('.', ',') + ' Go' : n >= 1048576 ? Math.round(n / 1048576) + ' Mo' : Math.round(n / 1024) + ' Ko'; };
const NOMS_BUCKETS = { videos: '🎬 Vidéos des chansons', audio: '🎵 Audio des chansons', 'videos-pub': '📹 Vidéos des publications', publications: '🖼 Photos des publications', 'messages-audio': '🎤 Messages vocaux', pochettes: '💿 Pochettes', flammes: '🔥 Flammes', scene: '📸 Photos de scène', avatars: '👤 Photos de profil', partenaires: '🤝 Partenaires', 'annonces-fichiers': '💼 Annonces' };
function jauge(titre, val, max, detail) {
  const pc = max ? Math.min(100, val / max * 100) : 0, niv = pc >= 80 ? 'rouge' : pc >= 60 ? 'orange' : 'vert';
  return `<div class="carte outil-jauge"><div class="oj-tete"><b>${titre}</b><span class="oj-pc ${niv}">${pc < 1 && pc > 0 ? '< 1' : Math.round(pc)} %</span></div>
    <div class="oj-barre"><div class="${niv}" style="width:${Math.max(pc, 1.5)}%"></div></div><div class="doux petit">${detail}</div></div>`;
}
async function ongletOutilsAdmin(zone) {
  zone.innerHTML = '<p class="doux">Analyse des outils…</p>';
  const [{ data: e, error }, { data: ech }] = await Promise.all([sb.rpc('outils_etat'), sb.from('outils_echeances').select('*').order('prochaine_echeance', { nullsFirst: false })]);
  if (error) { zone.innerHTML = `<p class="doux">${esc(error.message)}</p>`; return; }
  const auj = dateKin();
  const echecsTaches = (e.taches || []).reduce((n, t) => n + (t.echecs || 0), 0);
  const ap = e.appels_30j || {};
  const histo = e.historique || [];
  const courbe = histo.length > 1 ? (() => {
    const v = histo.map((h) => Number(h.stockage) || 0), mx = Math.max(...v) * 1.05 || 1, mn = Math.min(...v) * 0.95;
    const pts = v.map((y, i) => `${(i / (v.length - 1) * 300).toFixed(1)},${(60 - (y - mn) / (mx - mn || 1) * 56).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 300 62" class="oj-courbe" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--or)" stroke-width="2.5"/></svg>`;
  })() : '<p class="doux petit">La courbe se dessine au fil des jours (une mesure chaque matin).</p>';
  const etatEch = (x) => {
    if (!x.prochaine_echeance) return x.periodicite === 'unique' || !Number(x.montant) ? '<span class="pg-etat ok">✓ Rien à payer</span>' : '<span class="pg-etat retard">📅 Date à indiquer</span>';
    const j = Math.round((new Date(x.prochaine_echeance + 'T12:00:00') - new Date(auj + 'T12:00:00')) / 864e5);
    return j < 0 ? `<span class="pg-etat retard">⚠️ Dépassée de ${-j} j</span>` : j <= x.rappel_jours ? `<span class="pg-etat retard">⏰ Dans ${j} j</span>` : `<span class="pg-etat ok">Dans ${j} j</span>`;
  };
  zone.innerHTML = `
    <div class="grille-act" style="margin-bottom:12px">
      <div class="tuile-act"><b>${(e.alertes || []).length}</b><span>alerte${(e.alertes || []).length > 1 ? 's' : ''} (14 j)</span></div>
      <div class="tuile-act"><b>${e.membres}</b><span>membres · ${e.push} avec notifications</span></div>
      <div class="tuile-act"><b>${echecsTaches ? '⚠️ ' + echecsTaches : '✓'}</b><span>tâches automatiques (24 h)</span></div>
    </div>
    ${(e.alertes || []).length ? `<div class="carte" style="padding:12px 14px;margin-bottom:10px"><b>🔔 Alertes récentes</b>${e.alertes.map((a) => `<div class="oj-alerte ${a.niveau}">${a.niveau === 'urgent' ? '🔴' : a.niveau === 'attention' ? '🟠' : '🔵'} ${esc(a.message)} <span class="doux petit">· ${esc(new Date(a.jour + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }))}</span></div>`).join('')}</div>` : ''}
    <h3 class="oj-section">🗄 Supabase (base de données et fichiers)</h3>
    ${jauge('Base de données', e.base_octets, e.base_quota, `${octets(e.base_octets)} sur ${octets(e.base_quota)} inclus dans l'offre Pro`)}
    ${jauge('Fichiers (chansons, photos, vidéos…)', e.stockage_octets, e.stockage_quota, `${octets(e.stockage_octets)} sur ${octets(e.stockage_quota)} inclus · ${e.nb_fichiers} fichiers`)}
    <div class="carte outil-jauge"><b>Évolution des fichiers</b>${courbe}</div>
    <details class="carte outil-jauge"><summary><b>Détail par type de fichier</b></summary>
      ${(e.par_bucket || []).map((b) => `<div class="oj-ligne"><span>${esc(NOMS_BUCKETS[b.bucket] || b.bucket)}</span><span class="doux">${b.nb} · <b>${octets(b.octets)}</b></span></div>`).join('')}</details>
    <div class="carte outil-jauge"><b>Bande passante (écoutes, vidéos, téléchargements)</b>
      <p class="doux petit" style="margin:6px 0">Quota inclus : 250 Go par mois, puis 0,09 $ par Go. Ce chiffre n'est visible que dans Supabase.</p>
      <a class="btn secondaire petit" href="https://supabase.com/dashboard/org/nvgmqbhecfmjattikbvx/usage" target="_blank" rel="noopener">Voir la consommation et la facture ↗</a></div>
    <h3 class="oj-section">📞 Appels (relais Cloudflare)</h3>
    <div class="carte outil-jauge"><div class="oj-tete"><b>Service d'appel</b><span id="oj-relais" class="pg-etat">Test…</span></div>
      <div class="oj-ligne"><span>Appels sur 30 jours</span><b>${ap.nb || 0} <span class="doux">(${ap.aboutis || 0} décrochés)</span></b></div>
      <div class="oj-ligne"><span>Durée totale</span><b>${ap.minutes_audio || 0} min audio · ${ap.minutes_video || 0} min vidéo</b></div>
      <div class="oj-ligne"><span>Volume estimé (si tout passait par le relais)</span><b>≈ ${octets(((ap.minutes_audio || 0) * 60 * 64000 / 8) + ((ap.minutes_video || 0) * 60 * 800000 / 8))}</b></div>
      <p class="doux petit" style="margin:6px 0 0">Le relais n'est utilisé que si la connexion directe échoue ; le volume réel est plus faible. Quota gratuit Cloudflare très large.</p>
      <a class="btn secondaire petit" style="margin-top:8px" href="https://dash.cloudflare.com/" target="_blank" rel="noopener">Ouvrir Cloudflare ↗</a></div>
    <h3 class="oj-section">⚙️ Santé des services</h3>
    <div class="carte outil-jauge">
      ${(e.taches || []).map((t) => `<div class="oj-ligne"><span>${esc({ 'echeances-pro': 'Échéances des formules', anniversaires: 'Anniversaires', 'rappels-bible': 'Rappels Bible', 'rappels-plans-lecture': 'Rappels des programmes', 'eteindre-flammes': 'Extinction des Flammes', 'surveiller-outils': 'Surveillance (chaque matin)' }[t.nom] || t.nom)}</span><span>${t.echecs ? `<b style="color:#d9822b">⚠️ ${t.echecs} échec(s)</b>` : t.ok ? '✅' : '<span class="doux">—</span>'} <span class="doux petit">${t.derniere ? depuisLe(t.derniere) : ''}</span></span></div>`).join('')}
      <div class="oj-ligne"><span>Envois (notifications, nettoyage) · 24 h</span><span>${e.envois_24h?.echecs ? `<b style="color:#d9822b">⚠️ ${e.envois_24h.echecs} échec(s)</b>` : '✅'} <span class="doux petit">${e.envois_24h?.total || 0} envois</span></span></div>
      <div class="oj-ligne"><span>Fichiers à effacer bloqués</span><span>${e.fichiers_en_erreur ? `<b style="color:#d9822b">${e.fichiers_en_erreur}</b>` : '✅ 0'}</span></div>
    </div>
    <h3 class="oj-section">📅 Abonnements et échéances</h3>
    <div id="oj-echeances">${(ech || []).map((x) => `<div class="carte pg-carte"><div class="pg-tete"><div style="flex:1;min-width:0"><b>${esc(x.nom)}</b>
        <div class="doux petit">${Number(x.montant) ? `${Number(x.montant).toLocaleString('fr-FR')} ${esc(x.devise)}` : 'Gratuit'} · ${{ mensuelle: 'chaque mois', annuelle: 'chaque année', unique: 'une seule fois' }[x.periodicite]}${x.prochaine_echeance ? ' · prochaine : ' + new Date(x.prochaine_echeance + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</div>
        ${x.note ? `<div class="doux petit">${esc(x.note)}</div>` : ''}</div>${etatEch(x)}</div>
        <div class="boutons" style="margin-top:8px">${x.prochaine_echeance && x.periodicite !== 'unique' ? `<button class="btn petit" data-ech-paye="${x.id}">✓ Payé, échéance suivante</button>` : ''}<button class="btn secondaire petit" data-ech-modif="${x.id}">✏ Modifier</button></div></div>`).join('')}</div>
    <button class="btn secondaire plein" id="oj-ajout-ech">＋ Ajouter un abonnement ou une dépense</button>
    <div class="carte outil-jauge" style="margin-top:14px"><b>🚨 En cas de panne complète</b>
      <p class="doux petit" style="margin:6px 0 0">Si Supabase lui-même est en panne, MongongoWay ne peut pas prévenir. Pour être alerté par e-mail, créez une surveillance gratuite (par exemple UptimeRobot) sur l'adresse du site. Les alertes ci-dessus arrivent chaque matin à 7 h 41 par notification.</p></div>`;
  // Test du relais d'appel (Cloudflare)
  sb.functions.invoke('identifiants-appel', { body: {} }).then(({ data, error: er }) => {
    const b = $('#oj-relais'); if (!b) return;
    if (er) { b.className = 'pg-etat retard'; b.textContent = '⚠️ Injoignable'; return; }
    b.className = 'pg-etat ' + (data?.relais ? 'ok' : 'retard'); b.textContent = data?.relais ? '✅ Relais actif' : '⚠️ Sans relais (connexion directe seulement)';
  });
  const formulaire = (x = {}) => {
    ouvrirModale(`<h2 style="margin-top:0">${x.id ? '✏ Modifier' : '＋ Ajouter'} une échéance</h2>
      <label>Nom<input id="ech-nom" maxlength="80" value="${esc(x.nom || '')}" placeholder="Ex. Supabase, forfait internet…"></label>
      <div style="display:flex;gap:8px"><label style="flex:1">Montant<input id="ech-montant" type="number" min="0" step="0.01" value="${x.montant ?? ''}"></label>
        <label>Devise<select id="ech-devise">${['USD', 'CDF', 'EUR'].map((d) => `<option ${x.devise === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
      <label>Fréquence<select id="ech-per">${[['mensuelle', 'Chaque mois'], ['annuelle', 'Chaque année'], ['unique', 'Une seule fois']].map(([v, l]) => `<option value="${v}" ${x.periodicite === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Prochaine échéance<input id="ech-date" type="date" value="${x.prochaine_echeance || ''}"></label>
      <label>Me prévenir (jours avant)<input id="ech-rappel" type="number" min="0" max="60" value="${x.rappel_jours ?? 7}"></label>
      <label>Note<input id="ech-note" maxlength="300" value="${esc(x.note || '')}"></label>
      <div class="actions-modale">${x.id ? '<button class="btn danger" id="ech-suppr">🗑</button>' : ''}<button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="ech-ok">Enregistrer</button></div>`);
    $('#ech-ok').onclick = async () => {
      const v = { nom: $('#ech-nom').value.trim(), montant: Number($('#ech-montant').value) || 0, devise: $('#ech-devise').value, periodicite: $('#ech-per').value,
        prochaine_echeance: $('#ech-date').value || null, rappel_jours: Math.max(0, Math.min(60, Number($('#ech-rappel').value) || 0)), note: $('#ech-note').value.trim() || null };
      if (!v.nom) return toast('Indiquez un nom.', true);
      const { error: er } = x.id ? await sb.from('outils_echeances').update(v).eq('id', x.id) : await sb.from('outils_echeances').insert(v);
      if (er) return erreur(er); fermerModale(); ongletOutilsAdmin(zone);
    };
    $('#ech-suppr')?.addEventListener('click', async () => {
      if (!confirm(`Supprimer « ${x.nom} » de la liste ?`)) return;
      const { error: er } = await sb.from('outils_echeances').delete().eq('id', x.id);
      if (er) return erreur(er); fermerModale(); ongletOutilsAdmin(zone);
    });
  };
  $('#oj-ajout-ech').onclick = () => formulaire();
  zone.querySelectorAll('[data-ech-modif]').forEach((b) => b.onclick = () => formulaire((ech || []).find((x) => x.id === b.dataset.echModif)));
  zone.querySelectorAll('[data-ech-paye]').forEach((b) => b.onclick = async () => {
    const x = (ech || []).find((y) => y.id === b.dataset.echPaye); const d = new Date(x.prochaine_echeance + 'T12:00:00');
    if (x.periodicite === 'annuelle') d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1);
    const nd = d.toISOString().slice(0, 10);
    const { error: er } = await sb.from('outils_echeances').update({ prochaine_echeance: nd }).eq('id', x.id);
    if (er) return erreur(er); toast(`✓ Prochaine échéance : ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.`); ongletOutilsAdmin(zone);
  });
}
// 📖 Programmes personnels de lecture biblique des membres : qui en a un, et le suit-il ?
async function ongletProgrammesAdmin(zone) {
  zone.innerHTML = '<p class="doux">Chargement…</p>';
  const [{ data, error }, { count: total }] = await Promise.all([
    sb.rpc('programmes_lecture_admin'),
    sb.from('profils').select('id', { count: 'exact', head: true })]);
  if (error) { zone.innerHTML = `<p class="doux">${esc(error.message)}</p>`; return; }
  const l = (data || []).map((x) => {
    const attendus = Math.max(0, x.jours_ecoules - 1);   // le jour en cours n'est pas encore « en retard »
    const retard = x.termine ? 0 : Math.max(0, attendus - x.lus_a_temps);
    const regularite = attendus ? Math.min(100, Math.round(x.lus_a_temps / attendus * 100)) : 100;
    return { ...x, retard, regularite };
  });
  const membres = new Set(l.map((x) => x.profil_id)).size;
  const aJour = l.filter((x) => x.termine || x.retard === 0).length;
  const etat = (x) => x.termine ? '<span class="pg-etat ok">🏁 Terminé</span>'
    : x.date_debut > dateKin() ? '<span class="pg-etat">⏳ Commence le ' + new Date(x.date_debut + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + '</span>'
    : x.retard === 0 ? '<span class="pg-etat ok">✅ À jour</span>'
    : `<span class="pg-etat retard">⚠️ ${x.retard} jour${x.retard > 1 ? 's' : ''} de retard</span>`;
  zone.innerHTML = `
    <div class="grille-act" style="margin-bottom:12px">
      <div class="tuile-act"><b>${membres}</b><span>membre${membres > 1 ? 's' : ''} avec un programme</span></div>
      <div class="tuile-act"><b>${Math.max(0, (total || 0) - membres)}</b><span>sans programme</span></div>
      <div class="tuile-act"><b>${aJour}/${l.length}</b><span>programme${l.length > 1 ? 's' : ''} suivi${l.length > 1 ? 's' : ''} à jour</span></div>
    </div>
    ${l.map((x) => `<div class="carte pg-carte">
      <div class="pg-tete">${avatar(x.nom, x.photo_path, 'avatar petit-avatar')}<div style="flex:1;min-width:0"><b>${esc(x.nom || 'Membre')}</b><div class="doux petit">📖 ${esc(x.titre)}</div></div>${etat(x)}</div>
      <div class="progression" style="margin:10px 0 4px"><div style="width:${Math.round(x.jours_lus / x.nb_jours * 100)}%"></div></div>
      <div class="pg-details petit doux">
        <span><b>${x.jours_lus}</b>/${x.nb_jours} jours lus</span>
        <span>jour ${Math.max(0, x.jours_ecoules)} du programme</span>
        <span>régularité <b>${x.regularite} %</b></span>
        <span>dernière lecture : ${x.derniere_lecture ? depuisLe(x.derniere_lecture) : 'aucune'}</span>
        <span>🔔 ${x.rappels?.length ? x.rappels.map((h) => h + ' h').join(', ') : 'sans rappel'}</span>
      </div></div>`).join('') || '<div class="vide"><span class="grand">📖</span>Aucun membre n\'a encore de programme de lecture.</div>'}
    <p class="doux petit" style="margin-top:10px">« À jour » : toutes les lectures jusqu'à hier sont faites (la lecture du jour peut encore se faire aujourd'hui). La régularité compte les jours lus à temps.</p>`;
}
async function ongletPartenairesAdmin(zone) {
  const debut30 = dateKin(new Date(Date.now() - 29 * 864e5));
  const debutMois = dateKin().slice(0, 8) + '01';
  const [{ data: liste, error }, { data: stats }] = await Promise.all([
    sb.from('partenaires').select('*').order('actif', { ascending: false }).order('fin', { ascending: false }),
    sb.from('partenaires_stats').select('*').gte('jour', debut30 < debutMois ? debut30 : debutMois)
  ]);
  if (error) { zone.innerHTML = '<div class="vide">Impossible de charger les partenaires.</div>'; return erreur(error); }
  const somme = (id, depuis) => (stats || []).filter((x) => x.partenaire_id === id && x.jour >= depuis)
    .reduce((t, x) => ({ vues: t.vues + x.vues, clics: t.clics + x.clics }), { vues: 0, clics: 0 });
  zone.innerHTML = `
    <div class="boutons" style="margin:0 0 12px"><button class="btn petit" id="part-ajouter">+ Ajouter un partenaire</button><a class="btn secondaire petit" href="#/partenaires">Voir la page « Nos partenaires »</a></div>
    ${(liste || []).map((p) => {
      const st = statutPartenaire(p), s30 = somme(p.id, debut30), l = logoPartenaire(p);
      return `<div class="carte part-admin" data-part="${p.id}">
        <div style="display:flex;gap:12px;align-items:center">
          <div class="ep-logo">${l ? `<img src="${esc(l)}" alt="">` : esc(p.nom.charAt(0).toUpperCase())}</div>
          <div style="flex:1;min-width:0"><b>${esc(p.nom)}</b> <span class="ep-formule ep-${p.formule}">${FORMULES_PART[p.formule].nom}</span>
            <div class="doux petit">${esc(dateCourte(p.debut))} → ${esc(dateCourte(p.fin))} · <span class="badge ${st.cls}">${st.txt}</span></div></div>
        </div>
        <div class="part-stats"><span><b>${s30.vues}</b> vues</span><span><b>${s30.clics}</b> clics</span><span class="doux petit">sur 30 jours</span></div>
        <div class="boutons">
          <button class="btn secondaire petit" data-part-modif="${p.id}">✏ Modifier</button>
          <button class="btn secondaire petit" data-part-actif="${p.id}">${p.actif ? '⏸ Désactiver' : '▶ Activer'}</button>
          <button class="btn secondaire petit" data-part-rapport="${p.id}">📊 Rapport du mois</button>
          <button class="btn danger petit" data-part-suppr="${p.id}">🗑</button>
        </div></div>`;
    }).join('') || '<div class="vide"><span class="grand">🤝</span>Aucun partenaire. Ajoutez le premier !</div>'}`;
  const trouver = (id) => (liste || []).find((x) => x.id === id);
  $('#part-ajouter').onclick = () => formulairePartenaire(null, () => ongletPartenairesAdmin(zone));
  zone.onclick = async (e) => {
    const m = e.target.closest('[data-part-modif]'), a = e.target.closest('[data-part-actif]'), r = e.target.closest('[data-part-rapport]'), d = e.target.closest('[data-part-suppr]');
    if (m) return formulairePartenaire(trouver(m.dataset.partModif), () => ongletPartenairesAdmin(zone));
    if (a) {
      const p = trouver(a.dataset.partActif);
      const { error: e2 } = await sb.from('partenaires').update({ actif: !p.actif }).eq('id', p.id);
      if (e2) return erreur(e2);
      partenairesCache.liste = null; toast(p.actif ? 'Partenaire désactivé.' : 'Partenaire activé.'); return ongletPartenairesAdmin(zone);
    }
    if (r) {
      const p = trouver(r.dataset.partRapport), sm = somme(p.id, debutMois);
      const parLieu = (lieu) => (stats || []).filter((x) => x.partenaire_id === p.id && x.jour >= debutMois && x.emplacement === lieu).reduce((t, x) => t + x.vues, 0);
      const mois = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa' });
      const texte = `MongongoWay — Rapport partenaire\n${p.nom} (formule ${FORMULES_PART[p.formule].nom})\nMois : ${mois}\n\nAffichages : ${sm.vues}${p.formule === 'or' ? ` (fil : ${parLieu('fil')}, page Bible : ${parLieu('bible')}, page partenaires : ${parLieu('page')})` : ''}\nClics vers votre contact : ${sm.clics}\nPartenariat jusqu'au : ${dateCourte(p.fin)}\n\nMerci de soutenir MongongoWay !`;
      ouvrirModale(`<h3 style="margin-top:0">📊 Rapport du mois</h3><textarea id="rapport-texte" rows="11" style="width:100%">${esc(texte)}</textarea>
        <div class="actions-modale"><button class="btn secondaire" data-fermer>Fermer</button><button class="btn secondaire" id="rapport-copier">📋 Copier</button><a class="btn" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(texte)}">💬 Envoyer par WhatsApp</a></div>`);
      $('#rapport-copier').onclick = () => { navigator.clipboard?.writeText($('#rapport-texte').value).then(() => toast('Rapport copié.'), () => {}); };
      return;
    }
    if (d) {
      const p = trouver(d.dataset.partSuppr);
      ouvrirModale(`<h3 style="margin-top:0">🗑 Supprimer « ${esc(p.nom)} » ?</h3><p>Le partenaire et toutes ses statistiques seront effacés définitivement.</p>
        <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn danger" id="ok-suppr-part">Supprimer définitivement</button></div>`);
      $('#ok-suppr-part').onclick = async (ev) => {
        ev.target.disabled = true;
        const { error: e3 } = await sb.from('partenaires').delete().eq('id', p.id);
        if (e3) { ev.target.disabled = false; return erreur(e3); }
        if (p.logo_path) sb.storage.from('partenaires').remove([p.logo_path]).then(() => {}, () => {});
        fermerModale(); partenairesCache.liste = null; toast('Partenaire supprimé.'); ongletPartenairesAdmin(zone);
      };
    }
  };
}
function formulairePartenaire(p, apres) {
  const auj = dateKin(), dans30 = dateKin(new Date(Date.now() + 30 * 864e5));
  ouvrirModale(`<h3 style="margin-top:0">${p ? '✏ Modifier le partenaire' : '🤝 Nouveau partenaire'}</h3>
    <label>Nom<input id="pa-nom" maxlength="80" value="${esc(p?.nom || '')}" placeholder="Ex. Pharmacie Bethel"></label>
    <label>Texte de l'encart <span class="doux petit">(160 caractères max.)</span><textarea id="pa-desc" maxlength="160" rows="2" placeholder="Ex. Vos médicaments à Ngaliema, livraison rapide">${esc(p?.description || '')}</textarea></label>
    <label>Formule<select id="pa-formule">${Object.entries(FORMULES_PART).map(([k, f]) => `<option value="${k}" ${p?.formule === k ? 'selected' : ''}>${f.nom}</option>`).join('')}</select></label>
    <div class="doux petit" style="margin:-4px 0 8px">Bronze : page « Nos partenaires ». Argent : + encart dans le fil. Or : + lecture du jour (2 places).</div>
    <label>Logo <span class="doux petit">(JPG, PNG ou WebP, 2 Mo max.)</span><input type="file" id="pa-logo" accept="image/jpeg,image/png,image/webp"></label>
    <div style="display:flex;gap:8px"><label style="flex:1">Bouton<select id="pa-ctype">
      <option value="whatsapp" ${!p || p.contact_type === 'whatsapp' ? 'selected' : ''}>💬 WhatsApp</option><option value="tel" ${p?.contact_type === 'tel' ? 'selected' : ''}>📞 Appeler</option>
      <option value="web" ${p?.contact_type === 'web' ? 'selected' : ''}>🌐 Site web</option><option value="aucun" ${p?.contact_type === 'aucun' ? 'selected' : ''}>Aucun</option></select></label>
      <label style="flex:2">Numéro ou adresse<input id="pa-cval" maxlength="300" value="${esc(p?.contact_valeur || '')}" placeholder="243 8xx xxx xxx ou https://…"></label></div>
    <div style="display:flex;gap:8px"><label style="flex:1">Début<input type="date" id="pa-debut" value="${esc(p?.debut || auj)}"></label><label style="flex:1">Fin<input type="date" id="pa-fin" value="${esc(p?.fin || dans30)}"></label></div>
    <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="pa-ok">Enregistrer</button></div>`);
  $('#pa-ok').onclick = async (e) => {
    const ligne = { nom: $('#pa-nom').value.trim(), description: $('#pa-desc').value.trim() || null, formule: $('#pa-formule').value,
      contact_type: $('#pa-ctype').value, contact_valeur: $('#pa-cval').value.trim() || null, debut: $('#pa-debut').value, fin: $('#pa-fin').value };
    if (ligne.nom.length < 2) return toast('Indiquez le nom du partenaire.', true);
    if (!ligne.debut || !ligne.fin || ligne.fin < ligne.debut) return toast('La date de fin doit être après la date de début.', true);
    if (ligne.contact_type !== 'aucun' && !lienContactPartenaire(ligne)) return toast(ligne.contact_type === 'web' ? 'L\'adresse du site doit commencer par https://' : 'Numéro incomplet (9 chiffres au moins).', true);
    e.target.disabled = true;
    try {
      const f = $('#pa-logo').files[0];
      if (f) {
        if (f.size > 2097152) throw new Error('Le logo dépasse 2 Mo.');
        const ext = (f.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
        const chemin = `logo-${Date.now()}.${ext}`;
        const { error: eu } = await sb.storage.from('partenaires').upload(chemin, f, { contentType: f.type });
        if (eu) throw eu;
        if (p?.logo_path) sb.storage.from('partenaires').remove([p.logo_path]).then(() => {}, () => {});
        ligne.logo_path = chemin;
      }
      const { error: es } = p ? await sb.from('partenaires').update(ligne).eq('id', p.id) : await sb.from('partenaires').insert(ligne);
      if (es) throw es;
      fermerModale(); partenairesCache.liste = null; toast(p ? 'Partenaire modifié.' : 'Partenaire ajouté.'); apres?.();
    } catch (err) { e.target.disabled = false; erreur(err); }
  };
}

// Numéros de téléphone (protégés) : seuls l'administrateur et l'administrateur B peuvent les obtenir
async function ajouterTelephones(lignes, champ) {
  const ids = [...new Set((lignes || []).map((x) => x[champ]).filter(Boolean))];
  if (!ids.length) return;
  const { data } = await sb.rpc('telephones_membres', { p_ids: ids });
  const tel = new Map((data || []).map((x) => [x.id, x.telephone]));
  for (const x of lignes) { x.profils = x.profils || {}; x.profils.telephone = tel.get(x[champ]) || ''; }
}
async function vueAdmin(onglet = 'artistes') {
  if (!estAdmin()) { location.hash = '#/profil'; return; }
  chargement();
  const [{ data: artistes }, { data: titres }, { data: tarifs }, { count: nbMembres }, { count: nbPublies }, { data: pubsAttente }, { data: recruteursTous }] = await Promise.all([
    sb.from('artistes').select('*, profils(nom_complet)').eq('statut', 'en_attente').order('cree_le'),
    sb.from('titres').select('*, artistes(nom_scene)').in('statut', ['en_attente_paiement', 'en_validation']).order('cree_le'),
    sb.from('tarifs').select('*').order('cle'),
    sb.from('profils').select('id', { count: 'exact', head: true }),
    sb.from('titres').select('*', { count: 'exact', head: true }).eq('statut', 'publie'),
    sb.from('publications').select('*, profils!auteur_id(nom_complet)').eq('statut', 'en_attente').order('cree_le'),
    sb.from('recruteurs').select('*, profils(nom_complet)').order('cree_le', { ascending: false })
  ]);
  await Promise.all([ajouterTelephones(artistes, 'profil_id'), ajouterTelephones(pubsAttente, 'auteur_id'), ajouterTelephones(recruteursTous, 'profil_id')]);
  const [{ data: artistesValides }, { count: nbAnnonces }, { count: nbFormules }, { count: nbSignalements }, { count: nbPaiements }] = await Promise.all([
    sb.from('artistes').select('id, nom_scene, type, cree_le, profil_id, profils(nom_complet), titres(statut)').eq('statut', 'valide').order('nom_scene'),
    sb.from('annonces').select('*', { count: 'exact', head: true }).eq('statut', 'en_attente'),
    sb.from('abonnements_pro').select('*', { count: 'exact', head: true }).eq('statut', 'demande'),
    sb.from('signalements').select('*', { count: 'exact', head: true }).eq('statut', 'nouveau'),
    sb.from('paiements').select('*', { count: 'exact', head: true }).eq('statut', 'en_attente')
  ]);
  const recAttente = (recruteursTous || []).filter((r) => r.statut === 'en_attente');
  const { data: enLigneMaint } = await sb.rpc('membres_en_ligne');

  vue.innerHTML = `
    <h1>Administration</h1>
    <div id="zone-notif"></div>
    <div class="chiffres">
      <button class="chiffre cliquable chiffre-en-ligne" id="btn-en-ligne"><b><span class="point-vert">●</span> ${enLigneMaint?.length ?? 0}</b><span>en ligne maintenant · noms et historique ›</span></button>
      <button class="chiffre cliquable" data-liste="membres"><b>${nbMembres ?? 0}</b><span>membres inscrits ›</span></button>
      <button class="chiffre cliquable" id="btn-frequentation"><b>📈</b><span>fréquentation · inscriptions et connexions par jour ›</span></button>
      <button class="chiffre cliquable" data-liste="artistes"><b>${artistesValides?.length ?? 0}</b><span>artistes ›</span></button>
      <button class="chiffre cliquable" data-liste="titres"><b>${nbPublies ?? 0}</b><span>titres publiés ›</span></button>
      <button class="chiffre cliquable" data-liste="avalider"><b>${(artistes?.length || 0) + (titres?.length || 0) + (pubsAttente?.length || 0) + recAttente.length + (nbAnnonces || 0) + (nbFormules || 0) + (nbSignalements || 0) + (nbPaiements || 0)}</b><span>à valider ›</span></button>
    </div>
    <div class="onglets" style="margin-top:0">
      <button data-o="artistes" class="${onglet === 'artistes' ? 'actif' : ''}">Artistes (${artistes?.length || 0})</button>
      <button data-o="titres" class="${onglet === 'titres' ? 'actif' : ''}">Titres (${titres?.length || 0})</button>
      <button data-o="publications" class="${onglet === 'publications' ? 'actif' : ''}">Publications (${pubsAttente?.length || 0})</button>
      <button data-o="recruteurs" class="${onglet === 'recruteurs' ? 'actif' : ''}">Recruteurs (${recAttente.length})</button>
      <button data-o="annonces" class="${onglet === 'annonces' ? 'actif' : ''}">Annonces (${nbAnnonces || 0})</button>
      <button data-o="paiements" class="${onglet === 'paiements' ? 'actif' : ''}">Paiements (${nbPaiements || 0})</button>
      <button data-o="formules" class="${onglet === 'formules' ? 'actif' : ''}">Formules (${nbFormules || 0})</button>
      <button data-o="signalements" class="${onglet === 'signalements' ? 'actif' : ''}">Signalements (${nbSignalements || 0})</button>
      <button data-o="membres" class="${onglet === 'membres' ? 'actif' : ''}">Membres</button>
      <button data-o="ecoutes" class="${onglet === 'ecoutes' ? 'actif' : ''}">🏆 Top 50</button>
      <button data-o="soutiens" class="${onglet === 'soutiens' ? 'actif' : ''}">Soutiens</button>
      <button data-o="tarifs" class="${onglet === 'tarifs' ? 'actif' : ''}">Tarifs</button>
      <button data-o="partenaires" class="${onglet === 'partenaires' ? 'actif' : ''}">🤝 Partenaires</button>
      <button data-o="activites" class="${onglet === 'activites' ? 'actif' : ''}">📋 Activités</button>
      <button data-o="classement" class="${onglet === 'classement' ? 'actif' : ''}">🏆 Classement</button>
      <button data-o="programmes" class="${onglet === 'programmes' ? 'actif' : ''}">📖 Programmes</button>
      <button data-o="outils" class="${onglet === 'outils' ? 'actif' : ''}">🖥 Outils</button>
    </div>
    <div id="admin-contenu" style="margin-top:14px"></div>`;
  $$('.onglets button').forEach((b) => b.onclick = () => vueAdmin(b.dataset.o));
  $$('[data-liste]').forEach((b) => b.onclick = () => listeNominativeAdmin(b.dataset.liste, artistesValides || []));
  $('#btn-en-ligne').onclick = () => fenetreEnLigne();
  $('#btn-frequentation').onclick = () => fenetreFrequentation(30);
  carteNotifications($('#zone-notif'));
  majAlertesAdmin();
  const zone = $('#admin-contenu');

  if (onglet === 'annonces') {
    const { data: ann } = await sb.from('annonces').select('*, profils!auteur_id(nom_complet, photo_path)').eq('statut', 'en_attente').order('cree_le');
    await ajouterTelephones(ann, 'auteur_id');
    zone.innerHTML = ann?.length ? ann.map((a) => `<div class="carte">${carteAnnonce(a).replace('<article class="carte annonce"', '<article class="annonce"')}
        <div class="doux petit">${esc(a.profils?.telephone || '')} · envoyée le ${dateCourte(a.cree_le)}</div>
        <div class="boutons" style="margin-top:10px"><button class="btn petit" data-annonce-ok="${a.id}">✓ Publier</button><button class="btn danger petit" data-annonce-refus="${a.id}">Refuser</button></div></div>`).join('')
      : '<div class="vide">Aucune annonce en attente.</div>';
    zone.onclick = async (e) => {
      const ok = e.target.closest('[data-annonce-ok]'), ko = e.target.closest('[data-annonce-refus]');
      if (!ok && !ko) return;
      let motif = null;
      if (ko) { motif = prompt('Motif du refus (facultatif) :', '') ?? null; if (motif === null) return; }
      const { error } = await sb.from('annonces').update(ok ? { statut: 'publie' } : { statut: 'refuse', motif_refus: motif || null }).eq('id', (ok || ko).dataset[ok ? 'annonceOk' : 'annonceRefus']);
      if (error) return erreur(error);
      toast(ok ? 'Annonce publiée.' : 'Annonce refusée.'); vueAdmin('annonces');
    };
  }
  if (onglet === 'partenaires') return ongletPartenairesAdmin(zone);
  if (onglet === 'activites') return ongletActivitesAdmin(zone);
  if (onglet === 'classement') return ongletClassementAdmin(zone);
  if (onglet === 'programmes') return ongletProgrammesAdmin(zone);
  if (onglet === 'outils') return ongletOutilsAdmin(zone);
  if (onglet === 'signalements') {
    const { data: sig, error: errSig } = await sb.from('signalements')
      .select('*, auteur:profils!auteur_id(nom_complet), cible:profils!cible_profil_id(nom_complet), publications(id, texte, evt_titre, statut, auteur_id, profils!auteur_id(nom_complet)), annonces(id, titre, statut)')
      .order('statut').order('cree_le', { ascending: false }).limit(100);
    if (errSig) erreur(errSig);
    const liste = sig || [];
    zone.innerHTML = liste.map((x) => `<div class="carte ${x.statut !== 'nouveau' ? 'traite' : ''}" data-sig="${x.id}">
        <div style="display:flex;justify-content:space-between;gap:10px"><b>⚑ ${esc(MOTIFS_SIGNALEMENT[x.motif] || x.motif)}</b><span class="badge ${x.statut === 'nouveau' ? 'en_attente' : x.statut === 'traite' ? 'publie' : 'refuse'}">${x.statut === 'nouveau' ? 'Nouveau' : x.statut === 'traite' ? 'Traité' : 'Rejeté'}</span></div>
        <div class="doux petit">Signalé par ${esc(x.auteur?.nom_complet || 'un membre')} · ${momentPrecis(x.cree_le)}</div>
        ${x.details ? `<p class="petit" style="margin:6px 0">« ${esc(x.details)} »</p>` : ''}
        <div class="petit" style="margin:6px 0">
          ${x.cible_profil_id ? `Membre : <a href="#/membre/${x.cible_profil_id}">${esc(x.cible?.nom_complet || 'voir le profil')}</a><br>` : ''}
          ${x.publications ? `Publication : <a href="#/pub/${x.publications.id}">${esc((x.publications.evt_titre || x.publications.texte || 'Photo').slice(0, 80))}</a>${x.publications.statut === 'refuse' ? ' <span class="doux">(masquée)</span>' : ''}<br>` : ''}
          ${x.annonces ? `Annonce : <a href="#/annonce/${x.annonces.id}">${esc(x.annonces.titre)}</a>${x.annonces.statut === 'refuse' ? ' <span class="doux">(masquée)</span>' : ''}<br>` : ''}
        </div>
        ${x.statut === 'nouveau' ? `<div class="boutons">
          ${x.publications?.statut === 'publie' || x.annonces?.statut === 'publie' ? '<button class="btn danger petit" data-masquer>Masquer le contenu</button>' : ''}
          ${x.publications?.auteur_id || x.cible_profil_id ? `<button class="btn secondaire petit" data-restreindre="${x.publications?.auteur_id || x.cible_profil_id}" data-nom="${esc(x.publications?.profils?.nom_complet || x.cible?.nom_complet || '')}">🛡 Restreindre l'auteur</button>` : ''}
          <button class="btn petit" data-sig-statut="traite">✓ Traité</button>
          <button class="btn secondaire petit" data-sig-statut="rejete">Rejeter</button></div>` : ''}
      </div>`).join('') || '<div class="vide"><span class="grand">⚑</span>Aucun signalement.</div>';
    zone.onclick = async (e) => {
      const c = e.target.closest('[data-sig]'); if (!c) return;
      const x = liste.find((y) => y.id === c.dataset.sig);
      if (e.target.closest('[data-masquer]')) {
        const r = x.publications ? await sb.from('publications').update({ statut: 'refuse' }).eq('id', x.publications.id)
          : await sb.from('annonces').update({ statut: 'refuse', motif_refus: 'Retirée après un signalement' }).eq('id', x.annonces.id);
        if (r.error) return erreur(r.error);
        await sb.from('signalements').update({ statut: 'traite', traite_le: new Date().toISOString(), traite_par: etat.session.user.id }).eq('id', x.id);
        toast('Contenu masqué, signalement traité.'); return vueAdmin('signalements');
      }
      const st = e.target.closest('[data-sig-statut]');
      if (st) {
        const { error: e2 } = await sb.from('signalements').update({ statut: st.dataset.sigStatut, traite_le: new Date().toISOString(), traite_par: etat.session.user.id }).eq('id', x.id);
        if (e2) return erreur(e2);
        vueAdmin('signalements');
      }
    };
    return;
  }
  if (onglet === 'paiements') {
    const [{ data: att, error: eA }, { data: rec }] = await Promise.all([
      sb.from('paiements').select(SELECT_PAIEMENT + ', profils!profil_id(nom_complet)').eq('statut', 'en_attente').order('cree_le'),
      sb.from('paiements').select(SELECT_PAIEMENT + ', profils!profil_id(nom_complet)').neq('statut', 'en_attente').order('cree_le', { ascending: false }).limit(30)
    ]);
    if (eA) erreur(eA);
    await ajouterTelephones(att, 'profil_id');
    zone.innerHTML = `<p class="doux petit">Appelez le membre, encaissez par Mobile Money, puis confirmez : le billet, le titre, l'abonnement ou le soutien s'active et le membre est prévenu.</p>
      <h3>À encaisser (${att?.length || 0})</h3>
      ${(att || []).map((x) => `<div class="carte" data-paie="${x.id}">
        <b>${esc(x.profils?.nom_complet || 'Membre')}</b> · ${detailPaiement(x)}
        <div style="margin:4px 0"><b style="color:var(--or);font-size:18px">${montant(x.montant, x.devise)}</b></div>
        <div class="doux petit">${OPERATEURS[x.operateur] || ''} : <a href="tel:+${esc(x.telephone || '')}">${x.telephone ? '+' + esc(x.telephone) : esc(x.profils?.telephone || '—')}</a> · demandé ${momentPrecis(x.cree_le)}${x.message ? ' · « ' + esc(x.message) + ' »' : ''}</div>
        <div class="boutons" style="margin-top:10px"><button class="btn petit" data-confirmer-paie>✓ Argent reçu · activer</button><button class="btn danger petit" data-refuser-paie>Refuser</button></div>
      </div>`).join('') || '<div class="vide petit">Aucun paiement à encaisser.</div>'}
      <h3>Derniers traités</h3>
      ${(rec || []).map((x) => `<div class="ligne-formule"><div><b>${esc(x.profils?.nom_complet || 'Membre')}</b><div class="doux petit">${detailPaiement(x)} · ${montant(x.montant, x.devise)}${x.reference_externe ? ' · réf. ' + esc(x.reference_externe) : ''}</div></div><span class="badge ${x.statut === 'reussi' ? 'publie' : 'refuse'}">${x.statut === 'reussi' ? 'Encaissé' : x.motif_refus === 'Annulé par le membre' ? 'Annulé' : 'Refusé'}</span></div>`).join('') || '<div class="vide petit">Rien pour le moment.</div>'}`;
    zone.onclick = async (e) => {
      const ok = e.target.closest('[data-confirmer-paie]'), ko = e.target.closest('[data-refuser-paie]');
      if (!ok && !ko) return;
      const id = e.target.closest('[data-paie]').dataset.paie;
      let error;
      if (ok) {
        const ref = prompt('Référence de la transaction Mobile Money (facultatif) :', '');
        if (ref === null) return;
        ok.disabled = true; ({ error } = await sb.rpc('confirmer_paiement', { p_id: id, p_reference: ref }));
      } else {
        const motif = prompt('Motif du refus (facultatif, envoyé au membre) :', 'Argent non reçu');
        if (motif === null) return;
        ko.disabled = true; ({ error } = await sb.rpc('refuser_paiement', { p_id: id, p_motif: motif }));
      }
      if (error) { (ok || ko).disabled = false; return erreur(error); }
      toast(ok ? '✓ Encaissé et activé : le membre est prévenu.' : 'Paiement refusé : le membre est prévenu.'); vueAdmin('paiements');
    };
  }
  if (onglet === 'formules') {
    // Deux liens vers « profils » (le membre et l'administrateur qui active) : on précise lequel
    const { data: ab, error: errAb } = await sb.from('abonnements_pro').select('*, profils!profil_id(nom_complet)').in('statut', ['demande', 'actif']).order('cree_le', { ascending: false });
    if (errAb) erreur(errAb);
    await ajouterTelephones(ab, 'profil_id');
    const dem = (ab || []).filter((a) => a.statut === 'demande'), act = (ab || []).filter((a) => a.statut === 'actif');
    zone.innerHTML = `<h3>Demandes à encaisser (${dem.length})</h3>
      ${dem.map((a) => `<div class="carte"><b>${esc(a.profils?.nom_complet || 'Membre')}</b> · ${esc(FORMULES_PRO[a.formule]?.libelle || a.formule)} · ${FORMULES_PRO[a.formule]?.duree || ''}
        <div class="doux petit">${fc(a.montant)} · Mobile Money : ${esc(a.telephone_paiement || a.profils?.telephone || '—')} · demandée le ${dateCourte(a.cree_le)}</div>
        <div class="boutons" style="margin-top:10px"><button class="btn petit" data-activer="${a.id}">✓ Paiement reçu · activer</button><button class="btn danger petit" data-refuser-formule="${a.id}">Refuser</button></div></div>`).join('') || '<div class="vide petit">Aucune demande.</div>'}
      <h3>Formules actives (${act.length})</h3>
      ${act.map((a) => `<div class="ligne-formule"><div><b>${esc(a.profils?.nom_complet || 'Membre')}</b><div class="doux petit">${esc(FORMULES_PRO[a.formule]?.libelle || a.formule)} · ${fc(a.montant)}</div></div><span class="badge publie">jusqu'au ${dateCourte(a.fin)}</span></div>`).join('') || '<div class="vide petit">Aucune formule active.</div>'}`;
    zone.onclick = async (e) => {
      const ok = e.target.closest('[data-activer]'), ko = e.target.closest('[data-refuser-formule]');
      if (!ok && !ko) return;
      (ok || ko).disabled = true;
      const { error } = ok ? await sb.rpc('activer_abonnement_pro', { p_id: ok.dataset.activer }) : await sb.rpc('refuser_abonnement_pro', { p_id: ko.dataset.refuserFormule });
      if (error) { (ok || ko).disabled = false; return erreur(error); }
      toast(ok ? '✓ Formule activée : le membre est prévenu.' : 'Demande refusée.'); vueAdmin('formules');
    };
  }
  if (onglet === 'artistes') {
    zone.innerHTML = artistes?.length ? artistes.map((a) => `
      <div class="carte">
        <h3>${esc(a.nom_scene)} <span class="badge">${esc(a.type)}</span></h3>
        <div class="doux petit">${esc(a.profils?.nom_complet || '')} · ${esc(a.profils?.telephone || '')} · demandé le ${dateCourte(a.cree_le)}</div>
        ${a.biographie ? `<p>${esc(a.biographie)}</p>` : ''}
        <div class="boutons">
          <button class="btn petit" data-artiste="${a.id}" data-statut="valide">✓ Valider</button>
          <button class="btn danger petit" data-artiste="${a.id}" data-statut="refuse">Refuser</button>
        </div>
      </div>`).join('') : '<div class="vide">Aucune demande d\'artiste en attente.</div>';
    const TYPES_ART = { solo: 'Solo', groupe: 'Groupe', chorale: 'Chorale' };
    zone.innerHTML = `<h3>Demandes en attente (${artistes?.length || 0})</h3>${zone.innerHTML}
      <h3>Artistes validés (${artistesValides?.length || 0})</h3>
      <p class="doux petit">Sur ${nbMembres ?? 0} membres inscrits, ${artistesValides?.length || 0} sont aussi artistes. Chaque artiste est d'abord un membre.</p>
      ${(artistesValides || []).map((a) => { const pub = (a.titres || []).filter((t) => t.statut === 'publie').length, tot = (a.titres || []).length;
        return `<div class="ligne-formule"><div><b>${esc(a.nom_scene)}</b> <span class="badge">${TYPES_ART[a.type] || esc(a.type)}</span><div class="doux petit">Compte : ${esc(a.profils?.nom_complet || 'Membre')} · artiste depuis le ${dateCourte(a.cree_le)}</div></div><span class="badge publie">${pub} titre${pub > 1 ? 's' : ''} publié${pub > 1 ? 's' : ''}${tot > pub ? ` · ${tot - pub} autre${tot - pub > 1 ? 's' : ''}` : ''}</span></div>`; }).join('') || '<div class="vide petit">Aucun artiste validé.</div>'}`;
    zone.onclick = async (e) => {
      const b = e.target.closest('[data-artiste]');
      if (!b) return;
      b.disabled = true;
      const { error } = await sb.from('artistes').update({ statut: b.dataset.statut }).eq('id', b.dataset.artiste);
      if (error) { b.disabled = false; return erreur(error); }
      toast(b.dataset.statut === 'valide' ? 'Artiste validé.' : 'Demande refusée.');
      vueAdmin('artistes');
    };
  }

  if (onglet === 'titres') {
    etat.file = titres || [];
    zone.innerHTML = titres?.length ? titres.map((t) => `
      <div class="carte">
        <div style="display:flex;gap:12px">
          ${imgPochette(t.pochette_path)}
          <div style="flex:1;min-width:0">
            <h3>${esc(t.titre)}</h3>
            <div class="doux petit">${esc(t.artistes?.nom_scene || '')} · ${esc(t.genre || '')} · ${duree(t.duree_sec)} · audio ${montant(t.prix_telechargement, t.devise)}${t.video_path ? ` · vidéo ${montant(t.prix_video, t.devise)}` : ''}</div>
            <span class="badge ${t.statut}">${STATUTS_TITRE[t.statut]}</span>
          </div>
        </div>
        ${t.paroles ? `<details style="margin-top:10px"><summary class="doux petit">Voir les paroles</summary><div class="paroles" style="margin-top:8px">${esc(t.paroles)}</div></details>` : ''}
        <div class="boutons">
          <button class="btn secondaire petit" data-ecouter="${t.id}">▶ Écouter</button>
          ${t.video_path ? `<button class="btn secondaire petit" data-clip="${t.id}">▶ Voir le clip</button>` : ''}
          <button class="btn petit" data-titre="${t.id}" data-statut="publie">✓ Publier</button>
          <button class="btn danger petit" data-titre="${t.id}" data-statut="refuse">Refuser</button>
        </div>
        <div class="motif cache" data-motif="${t.id}">
          <label>Motif du refus (visible par l'artiste)</label>
          <input placeholder="Ex. qualité audio insuffisante">
          <button class="btn danger petit" style="margin-top:8px" data-confirmer-refus="${t.id}">Confirmer le refus</button>
        </div>
      </div>`).join('') : '<div class="vide">Aucun titre à valider.</div>';
    zone.onclick = async (e) => {
      const ec = e.target.closest('[data-ecouter]');
      if (ec) return jouer(titres.find((x) => x.id === ec.dataset.ecouter));
      const cl = e.target.closest('[data-clip]');
      if (cl) {
        const tc = titres.find((x) => x.id === cl.dataset.clip);
        const { data: u, error: eu } = await sb.storage.from('videos').createSignedUrl(tc.video_path, 3600);
        if (eu) return erreur(eu);
        audio.pause();
        ouvrirModale(`<h2 style="margin-top:0">${esc(tc.titre)}</h2><video class="video-adaptee" src="${esc(u.signedUrl)}" controls controlslist="nodownload" autoplay playsinline></video><button class="btn secondaire plein" data-fermer>Fermer</button>`);
        return;
      }
      const b = e.target.closest('[data-titre]');
      if (b && b.dataset.statut === 'refuse') return $(`[data-motif="${b.dataset.titre}"]`).classList.remove('cache');
      const cr = e.target.closest('[data-confirmer-refus]');
      const id = b?.dataset.titre || cr?.dataset.confirmerRefus;
      if (!id) return;
      const maj = cr
        ? { statut: 'refuse', motif_refus: $(`[data-motif="${id}"] input`).value.trim() || null }
        : { statut: 'publie', motif_refus: null };
      (b || cr).disabled = true;
      const { error } = await sb.from('titres').update(maj).eq('id', id);
      if (error) { (b || cr).disabled = false; return erreur(error); }
      toast(maj.statut === 'publie' ? 'Titre publié : il est visible par tous.' : 'Titre refusé.');
      vueAdmin('titres');
    };
  }

  if (onglet === 'publications') {
    const p0 = pubsAttente || [];
    zone.innerHTML = p0.length ? p0.map((p) => `
      <div class="carte" data-mod="${p.id}">
        <div class="doux petit">${p.type === 'evenement' ? '📅 Événement' : '✦ Publication'} · ${esc(p.profils?.nom_complet || '')} · ${esc(p.profils?.telephone || '')} · ${momentPrecis(p.cree_le)}</div>
        ${p.type === 'evenement' ? `<h3 style="margin:8px 0 2px">${esc(p.evt_titre)}</h3><div class="doux petit">${dateEvenement(p.evt_date)}${p.evt_lieu ? ' · ' + esc(p.evt_lieu) : ''}</div>` : ''}
        ${p.texte ? `${blocTexte(p.texte)}` : ''}
        ${p.video_path ? `<video src="${esc(urlVideoPub(p.video_path))}" controls playsinline preload="metadata" class="pub-video-admin"></video>` : ''}${galerie(p)}
        <div class="boutons">
          <button class="btn petit" data-valider="${p.id}">✓ Valider</button>
          <button class="btn danger petit" data-refuser="${p.id}">Refuser</button>
        </div>
        <div class="motif cache"><label>Motif du refus (visible par l'auteur)</label><input placeholder="Ex. contenu hors sujet">
          <button class="btn danger petit" style="margin-top:8px" data-confirmer="${p.id}">Confirmer le refus</button></div>
      </div>`).join('') : '<div class="vide">Aucune publication à valider.</div>';
    zone.onclick = async (e) => {
      const r = e.target.closest('[data-refuser]');
      if (r) return $('.motif', r.closest('[data-mod]')).classList.remove('cache');
      const v = e.target.closest('[data-valider]'), c = e.target.closest('[data-confirmer]');
      const b = v || c; if (!b) return;
      const carte = b.closest('[data-mod]');
      const maj = v ? { statut: 'publie', motif_refus: null } : { statut: 'refuse', motif_refus: $('.motif input', carte).value.trim() || null };
      b.disabled = true;
      const { error } = await sb.from('publications').update(maj).eq('id', carte.dataset.mod);
      if (error) { b.disabled = false; return erreur(error); }
      toast(v ? 'Publication validée : visible par tous.' : 'Publication refusée.');
      vueAdmin('publications');
    };
  }

  if (onglet === 'recruteurs') {
    const carteRec = (r) => `
      <div class="carte">
        <h3 style="margin:0">${esc(r.entreprise)} ${r.statut === 'valide' ? '<span class="badge" style="color:var(--vert)">Validé</span>' : r.statut === 'refuse' ? '<span class="badge" style="color:var(--rouge)">Refusé</span>' : '<span class="badge">En attente</span>'}</h3>
        <div class="doux petit">${esc(r.profils?.nom_complet || '')} · ${esc(r.profils?.telephone || '')} · demandé le ${dateCourte(r.cree_le)}</div>
        <div class="petit" style="margin-top:6px">${[r.secteur && 'Secteur : ' + esc(r.secteur), r.ville && 'Ville : ' + esc(r.ville), r.site_web && `Site : <a href="${esc(lienExterne(r.site_web))}" target="_blank" rel="noopener noreferrer">${esc(r.site_web)}</a>`].filter(Boolean).join(' · ')}</div>
        ${r.motif ? `<p class="petit">${texteRiche(r.motif)}</p>` : ''}
        <div class="boutons">
          ${r.statut !== 'valide' ? `<button class="btn petit" data-rec="${r.profil_id}" data-statut="valide">✓ Valider</button>` : ''}
          ${r.statut === 'en_attente' ? `<button class="btn danger petit" data-rec="${r.profil_id}" data-statut="refuse">Refuser</button>` : ''}
          ${r.statut === 'valide' ? `<button class="btn danger petit" data-rec="${r.profil_id}" data-statut="refuse">Retirer l'accès</button>` : ''}
          <a class="btn secondaire petit" href="#/messages/${r.profil_id}">✉ Message</a>
        </div>
      </div>`;
    const autres = (recruteursTous || []).filter((r) => r.statut !== 'en_attente');
    zone.innerHTML = (recAttente.length ? recAttente.map(carteRec).join('') : '<div class="vide">Aucune demande de recruteur en attente.</div>')
      + (autres.length ? `<h3 style="margin-top:22px">Recruteurs déjà traités</h3>${autres.map(carteRec).join('')}` : '')
      + '<p style="margin-top:16px"><a class="btn secondaire" href="#/recruteur">🔎 Rechercher des candidats</a></p>';
    zone.onclick = (e) => {
      const b = e.target.closest('[data-rec]');
      if (!b) return;
      const appliquer = async (motif) => {
        const { error } = await sb.from('recruteurs').update({ statut: b.dataset.statut, motif_refus: motif || null }).eq('profil_id', b.dataset.rec);
        if (error) return erreur(error);
        fermerModale(); toast(b.dataset.statut === 'valide' ? 'Recruteur validé.' : 'Accès refusé.'); vueAdmin('recruteurs');
      };
      if (b.dataset.statut === 'valide') return appliquer();
      ouvrirModale(`<h2 style="margin-top:0">Refuser ce recruteur</h2><label for="motif-rec">Motif (visible par la personne)</label>
        <textarea id="motif-rec" rows="3" maxlength="300" placeholder="Ex. : entreprise introuvable, informations incomplètes…"></textarea>
        <button class="btn danger plein" id="ok-rec" style="margin-top:10px">Confirmer</button>`);
      $('#ok-rec').onclick = () => appliquer($('#motif-rec').value.trim());
    };
  }

  if (onglet === 'membres') {
    const [{ data: membres, error: e3 }, { data: lieux }] = await Promise.all([sb.rpc('liste_membres'), sb.from('localisations').select('profil_id, pays, ville')]);
    const lieuDe = Object.fromEntries((lieux || []).map((x) => [x.profil_id, x]));
    if (e3) throw e3;
    const roles = { croyant: 'Croyant', artiste: 'Artiste', admin: 'Administrateur' };
    const quand = (d) => {
      if (!d) return 'jamais';
      const min = Math.round((Date.now() - new Date(d)) / 60000);
      if (min < 1) return 'à l\'instant';
      if (min < 60) return `il y a ${min} min`;
      if (min < 1440) return `il y a ${Math.round(min / 60)} h`;
      return `le ${dateCourte(d)}`;
    };
    // « Nouveau » = inscrit depuis ma dernière consultation de cette liste (gardé pendant toute la visite)
    const vu = await dernierVuAdmin('membres');
    const recent = (d) => d && new Date(d) > vu;
    const liste = [...(membres || [])].sort((a, b) => (recent(b.inscrit_le) ? 1 : 0) - (recent(a.inscrit_le) ? 1 : 0));
    const nbEnLigne = liste.filter((m) => estEnLigne(m.derniere_activite)).length;
    zone.innerHTML = `
      <p class="doux petit" style="margin-top:0">${liste.length} membre${liste.length > 1 ? 's' : ''} (vous exclu) · <span class="en-ligne">● ${nbEnLigne} en ligne</span>${liste.filter((m) => recent(m.inscrit_le)).length ? ` · <b>${liste.filter((m) => recent(m.inscrit_le)).length} nouveau${liste.filter((m) => recent(m.inscrit_le)).length > 1 ? 'x' : ''}</b> en tête` : ''} · puis les plus récemment actifs.</p>
      <div class="recherche"><input id="cherche-membre" type="search" placeholder="Rechercher un nom, un numéro, une ville ou un pays…"></div>
      <div id="liste-membres"></div>`;
    const dessiner = (l) => {
      $('#liste-membres').innerHTML = l.length ? l.map((m) => `
        <div class="carte" style="display:flex;gap:12px;align-items:center;padding:12px 14px">
          <div class="avatar petit-avatar">${esc((m.nom_complet || '?').charAt(0).toUpperCase())}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:600">${esc(m.nom_complet || 'Sans nom')} ${recent(m.inscrit_le) ? '<span class="badge en_attente">Nouveau</span>' : ''}</div>
            <div class="doux petit">${esc(m.telephone || '')} · ${m.role === 'admin' ? 'Administrateur' : m.nom_artiste ? 'Artiste' : 'Croyant'}${m.nom_artiste ? ' (' + esc(m.nom_artiste) + ')' : ''}</div>
            <div class="petit">${lieuDe[m.id] ? `📍 ${esc(lieuDe[m.id].ville)}, ${esc(lieuDe[m.id].pays)}` : '<span class="doux">📍 Pays et ville pas encore renseignés</span>'}</div>
            <div class="petit" style="margin-top:2px">${estEnLigne(m.derniere_activite)
              ? '<span class="en-ligne">● En ligne</span>'
              : `<span class="doux">Dernière connexion : ${momentPrecis(m.derniere_activite)}${m.derniere_activite ? ` (${quand(m.derniere_activite)})` : ''}</span>`}</div>
            <div class="doux petit">Inscrit ${momentPrecis(m.inscrit_le)}</div>
            <div class="petit" style="margin-top:4px">${m.abonne_jusqu_au ? `<span class="badge valide">Abonné jusqu'au ${dateCourte(m.abonne_jusqu_au)}</span>` : '<span class="badge">Non abonné</span>'}
              <button class="lien-bouton petit" data-abonner="${m.id}" style="margin-left:8px">${m.abonne_jusqu_au ? 'Prolonger' : 'Activer un abonnement'}</button></div>
          </div>
        </div>`).join('') : '<div class="vide">Aucun membre pour le moment.</div>';
    };
    dessiner(liste);
    clearTimeout(vueAdmin._rafraichir);
    vueAdmin._rafraichir = setTimeout(() => { if (location.hash.startsWith('#/admin/membres') && !$('#cherche-membre')?.value && $('#modale').classList.contains('cache')) vueAdmin('membres'); }, 60000);
    $('#liste-membres').onclick = (e) => {
      const b = e.target.closest('[data-abonner]');
      if (!b) return;
      const m = liste.find((x) => x.id === b.dataset.abonner);
      ouvrirModale(`
        <h2 style="margin-top:0">Abonnement de ${esc(m.nom_complet || 'ce membre')}</h2>
        <p class="doux petit">À utiliser pour un paiement reçu en main propre, un abonnement offert ou un test. ${m.abonne_jusqu_au ? 'La durée s\'ajoute à l\'abonnement en cours.' : ''}</p>
        ${Object.entries(FORMULES).map(([k, f]) => `<button class="btn secondaire plein" data-formule="${k}" style="margin-top:10px">${f.nom} · ${montant(prixFormule(k))}</button>`).join('')}
        <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
      $$('[data-formule]').forEach((bf) => bf.onclick = async () => {
        bf.disabled = true;
        const { data: fin, error: ea } = await sb.rpc('accorder_abonnement', { p_profil: m.id, p_formule: bf.dataset.formule });
        if (ea) { bf.disabled = false; return erreur(ea); }
        fermerModale();
        toast(`Abonnement actif jusqu'au ${dateCourte(fin)}.`);
        vueAdmin('membres');
      });
    };
    $('#cherche-membre').oninput = (e) => {
      const q = sansAccent(e.target.value.trim());
      dessiner(!q ? liste : liste.filter((m) => sansAccent(m.nom_complet).includes(q) || (m.telephone || '').includes(q) || sansAccent((lieuDe[m.id]?.ville || '') + ' ' + (lieuDe[m.id]?.pays || '')).includes(q)));
    };
  }

  if (onglet === 'ecoutes') {
    // Top 50 : général ou par artiste — lectures, lecteurs, puis le détail de chaque lecteur
    const choixArt = sessionStorage.getItem('mw-top-artiste') || '';
    const { data: top, error: e4 } = await sb.rpc('top_titres', { p_artiste: choixArt || null, p_limite: 50 });
    if (e4) throw e4;
    const tit = (top || []).map((t) => ({ id: t.titre_id, titre: t.titre, nb_ecoutes: Number(t.lectures), nb_auditeurs: Number(t.lecteurs), artistes: { nom_scene: t.artiste }, album: t.album }));
    const artOpts = (artistesValides || []).map((a) => `<option value="${a.id}" ${a.id === choixArt ? 'selected' : ''}>${esc(a.nom_scene)}</option>`).join('');
    zone.innerHTML = `
      <div class="top-entete"><label>🏆 Top 50 <select id="top-artiste"><option value="">Tous les artistes</option>${artOpts}</select></label></div>
      <p class="doux petit" style="margin-top:6px">Classé par nombre de lectures. Lecteurs = personnes différentes. Touchez un titre pour voir chaque lecteur et combien de fois il l'a écouté.</p>
      ${tit.map((t, i) => `
        <button class="carte" data-auditeurs="${t.id}" style="width:100%;display:flex;gap:12px;align-items:center;text-align:left;cursor:pointer;color:var(--texte);font:inherit">
          <div class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</div>
          <div style="flex:1;min-width:0"><b>${esc(t.titre)}</b><div class="doux petit">${esc(t.artistes.nom_scene || '')}${t.album ? ' · ' + esc(t.album) : ''}</div></div>
          <div class="compte-auditeurs"><b>${t.nb_ecoutes.toLocaleString('fr-FR')}</b><span>lectures</span></div>
          <div class="compte-auditeurs"><b>${t.nb_auditeurs.toLocaleString('fr-FR')}</b><span>lecteurs</span></div>
        </button>`).join('') || '<div class="vide">Aucun titre publié.</div>'}`;
    $('#top-artiste').onchange = (e) => { sessionStorage.setItem('mw-top-artiste', e.target.value); vueAdmin('ecoutes'); };
    if (choixArt) {   // un artiste choisi : son tableau complet (albums, chansons) avec les noms des lecteurs
      zone.querySelectorAll('[data-auditeurs], .top-entete ~ p').forEach((x) => x.remove());
      const z = document.createElement('div'); zone.appendChild(z);
      statsEcoutesArtiste(z, choixArt);
    }
    zone.onclick = async (e) => {
      const b = e.target.closest('[data-auditeurs]');
      if (!b) return;
      const t = tit.find((x) => x.id === b.dataset.auditeurs);
      ouvrirModale('<div class="chargement">Chargement…</div>');
      const { data: aud, error: e5 } = await sb.rpc('ecoutes_du_titre', { p_titre_id: t.id });
      if (e5) { fermerModale(); return erreur(e5); }
      ouvrirModale(`
        <h2 style="margin-top:0">${esc(t.titre)}</h2>
        <p class="doux petit">${(aud || []).length} auditeur${(aud || []).length > 1 ? 's' : ''} · ${t.nb_ecoutes} lectures · du plus assidu au moins assidu</p>
        ${(aud || []).map((a, i) => `
          <div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--ligne)">
            <div class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</div>
            <div style="flex:1;min-width:0"><b>${esc(a.nom_complet || 'Sans nom')}</b>
              <div class="doux petit">${esc(a.telephone || '')} · ${a.role === 'admin' ? 'Administrateur' : 'Membre'} · dernière écoute ${momentPrecis(a.derniere)}</div></div>
            <div class="compte-auditeurs"><b>${a.nb}</b><span>fois</span></div>
          </div>`).join('') || '<p class="doux">Personne n\'a encore écouté ce titre depuis la mise en place du comptage.</p>'}
        <button class="btn secondaire plein" data-fermer>Fermer</button>`);
    };
  }

  if (onglet === 'soutiens') {
    const { data: sts, error: e2 } = await sb.from('soutiens')
      .select('montant, montant_artiste, montant_plateforme, devise, message, cree_le, artistes(nom_scene), profils(nom_complet)')
      .order('cree_le', { ascending: false }).limit(200);
    if (e2) throw e2;
    const somme = (k) => (sts || []).reduce((t, x) => t + Number(x[k] || 0), 0);
    zone.innerHTML = `
      <div class="chiffres">
        <div class="chiffre"><b>${montant(somme('montant'))}</b><span>soutiens reçus</span></div>
        <div class="chiffre"><b>${montant(somme('montant_artiste'))}</b><span>part des artistes</span></div>
        <div class="chiffre"><b>${montant(somme('montant_plateforme'))}</b><span>part de l'administration</span></div>
      </div>
      ${(sts || []).map((x) => `
        <div class="carte">
          <h3>${esc(x.artistes?.nom_scene || 'Artiste')} · ${montant(x.montant, x.devise)}</h3>
          <div class="doux petit">De ${esc(x.profils?.nom_complet || 'un fidèle')} · ${dateCourte(x.cree_le)} · artiste ${montant(x.montant_artiste, x.devise)} · administration ${montant(x.montant_plateforme, x.devise)}</div>
          ${x.message ? `<p>« ${esc(x.message)} »</p>` : ''}
        </div>`).join('') || '<div class="vide">Aucun soutien pour le moment.</div>'}`;
  }

  if (onglet === 'tarifs') {
    const libelles = {
      frais_depot_titre: 'Frais de dépôt par titre ($)',
      prix_telechargement_defaut: 'Prix du téléchargement audio par défaut ($)',
      prix_video_defaut: 'Prix du téléchargement vidéo par défaut ($)',
      part_artiste_pourcent: 'Part de l\'artiste sur un téléchargement (%)',
      part_artiste_soutien_pourcent: 'Part de l\'artiste sur un soutien (%) — le reste revient à l\'administration',
      soutien_minimum: 'Montant minimum d\'un soutien ($)',
      abonnement_trimestriel: 'Abonnement Premium 3 mois ($)',
      abonnement_annuel: 'Abonnement Premium 1 an ($)'
    };
    zone.innerHTML = `
      <form id="form-tarifs" class="carte">
        ${(tarifs || []).filter((t) => t.cle !== 'abonnement_mensuel').map((t) => `
          <label for="tarif-${t.cle}">${esc(libelles[t.cle] || t.description || t.cle)}</label>
          <input id="tarif-${t.cle}" data-cle="${t.cle}" type="number" min="0" step="0.01" value="${t.montant}">`).join('')}
        <button class="btn plein" type="submit">Enregistrer les tarifs</button>
      </form>`;
    $('#form-tarifs').onsubmit = async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      for (const inp of $$('[data-cle]', zone)) {
        const { error } = await sb.from('tarifs').update({ montant: Number(inp.value) }).eq('cle', inp.dataset.cle);
        if (error) { e.submitter.disabled = false; return erreur(error); }
      }
      e.submitter.disabled = false;
      toast('Tarifs enregistrés.');
    };
  }
}

// =========================================================
// PAGE D'UN ARTISTE (albums dans l'ordre)
// =========================================================
// =========================================================
// RECUEIL DE CHANTS « Chantons dans la Voie » (Theway) — liste + mode présentation
// =========================================================
let recueilChants = null;
async function chargerChants() {
  if (!recueilChants) recueilChants = await (await fetch('chants.json?v=140')).json();
  return recueilChants;
}
const sansAccents = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();
const lsLire = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsEcrire = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
const numChant = (c) => (c.n === 0 ? 'H' : c.n);
async function vueChants(param) {
  chargement();
  const chants = await chargerChants();
  if (param !== undefined && param !== '') {
    const c = chants.find((x) => String(x.n) === String(param));
    if (c) return presenterChant(chants, c);
  }
  vue.innerHTML = `
    <div class="tete-chants"><a class="retour-chants" href="#/musique">‹</a><h1>🎼 Recueil de chants</h1></div>
    <p class="doux petit" style="margin:-6px 0 12px">« Chantons dans la Voie » · ${chants.length - 1} chants et l'hymne. Touchez un chant pour l'afficher en mode présentation.</p>
    <div class="recherche"><input id="cherche-chant" type="search" inputmode="search" placeholder="N° du chant ou titre (ex. 53 ou « quel ami »)…" autocomplete="off"></div>
    <div id="liste-chants" class="liste-chants"></div>`;
  const champ = $('#cherche-chant');
  const dessiner = () => {
    const q = champ.value.trim();
    let res = chants;
    if (/^\d+$/.test(q)) {
      res = chants.filter((c) => String(c.n).startsWith(q)).sort((a, b) => (a.n === +q ? -1 : b.n === +q ? 1 : a.n - b.n));
    } else if (q) {
      const m = sansAccents(q);
      const parTitre = chants.filter((c) => sansAccents(c.titre).includes(m));
      const parTexte = chants.filter((c) => !parTitre.includes(c) && sansAccents(c.strophes.join(' ')).includes(m));
      res = [...parTitre, ...parTexte];
    }
    $('#liste-chants').innerHTML = res.length ? res.map((c) => `
      <a class="ligne-chant" href="#/chants/${c.n}" data-id="chant-${c.n}">
        <span class="num-chant">${numChant(c)}</span>
        <span class="titre-chant">${esc(c.titre)}</span>
        <span class="doux">›</span></a>`).join('') : '<div class="vide">Aucun chant trouvé.</div>';
  };
  champ.addEventListener('input', dessiner);
  champ.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const a = $('#liste-chants a'); if (a) location.hash = a.getAttribute('href'); }
  });
  dessiner();
}
// Diapositives : chaque strophe, et le refrain repris après chaque couplet (comme au culte)
function diapositivesChant(c, repeter) {
  const st = c.strophes;
  const iRef = st.findIndex((x) => /^refrain/i.test(x));
  if (!repeter || iRef < 0) return st.slice();
  const ref = st[iRef];
  const out = [];
  st.forEach((x, i) => {
    if (i === iRef) { if (!out.length || out[out.length - 1] !== ref) out.push(ref); return; }
    out.push(x);
    const fin = i + 1 >= st.length || /^\d/.test(st[i + 1]);   // fin d'un couplet (le suivant commence par un numéro)
    if (fin && i !== iRef - 1) out.push(ref);
  });
  if (out[out.length - 1] !== ref) out.push(ref);
  return out;
}
// Écran toujours allumé tant qu'une chanson du recueil est ouverte (on chante sans toucher le téléphone)
const veilleChant = { verrou: null };
async function garderEcranChant() {
  if (!('wakeLock' in navigator) || veilleChant.verrou || document.visibilityState !== 'visible') return;
  try { veilleChant.verrou = await navigator.wakeLock.request('screen'); veilleChant.verrou.addEventListener('release', () => { veilleChant.verrou = null; }); } catch (_) {}
}
function libererEcranChant() { try { veilleChant.verrou?.release(); } catch (_) {} veilleChant.verrou = null; }
// Android relâche le verrou quand on quitte l'application : on le reprend au retour
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.querySelector('#pres')) garderEcranChant(); });
// En quittant la chanson, l'écran peut de nouveau s'éteindre normalement
window.addEventListener('hashchange', () => setTimeout(() => { if (!document.querySelector('#pres')) libererEcranChant(); }, 400));
function presenterChant(chants, c) {
  let repeter = lsLire('mw-chant-refrain') !== 'non';
  let entier = lsLire('mw-chant-vue') !== 'diapos';   // par défaut : la chanson entière sur l'écran
  let diapos = [], i = 0, zoom = 1, taillePx = 16;   // zoom propre à chaque chant (1 = ajusté automatiquement)
  const idx = chants.indexOf(c);
  const prec = chants[idx - 1], suiv = chants[idx + 1];
  garderEcranChant();
  vue.innerHTML = `
    <div class="presentation-chant" id="pres">
      <div class="pc-haut">
        <a class="pc-bouton" href="#/chants" title="Liste des chants">✕</a>
        <div class="pc-titre"><span class="pc-num">${numChant(c)}</span> ${esc(c.titre)}</div>
        <button class="pc-bouton" id="pc-ecran" title="Plein écran">⛶</button>
      </div>
      <div class="pc-scene" id="pc-scene"><div class="pc-texte" id="pc-texte"></div></div>
      <div class="pc-points" id="pc-points"></div>
      <div class="pc-bas">
        <button class="pc-bouton" id="pc-prec">‹</button>
        <div class="pc-outils">
          <button class="pc-puce" id="pc-entier"></button>
          <button class="pc-puce" id="pc-refrain"></button>
          <button class="pc-puce" id="pc-moins">A−</button><button class="pc-puce" id="pc-plus">A+</button>
          <button class="pc-puce cache" id="pc-ajuster">⤢ Ajuster</button>
        </div>
        <button class="pc-bouton" id="pc-suiv">›</button>
      </div>
      <div class="pc-chants">
        ${prec ? `<a href="#/chants/${prec.n}">‹ ${numChant(prec)}</a>` : '<span></span>'}
        <form id="pc-aller"><input id="pc-n" type="number" inputmode="numeric" min="0" max="${chants.length - 1}" placeholder="Aller au n°"></form>
        ${suiv ? `<a href="#/chants/${suiv.n}">${numChant(suiv)} ›</a>` : '<span></span>'}
      </div>
    </div>`;
  const scene = $('#pc-scene'), texte = $('#pc-texte');
  // Mise en page « comme dans le PDF » : titre en capitales numéroté, couplets avec numéro en retrait, refrain en retrait
  const formaterLivret = (ch) => {
    const lignes = (t) => esc(t).replace(/\n/g, '<br>');
    const blocs = ch.strophes.map((x) => {
      const r = x.match(/^Refrain\s*:?\s*\n?([\s\S]*)$/i);
      if (r) return `<div class="lv-refrain"><b>Refrain :</b><div>${lignes(r[1])}</div></div>`;
      const m = x.match(/^(\d+)\.\s*([\s\S]*)$/);
      if (m) return `<div class="lv-couplet"><span class="lv-n">${m[1]}.</span><div>${lignes(m[2])}</div></div>`;
      return `<div class="lv-bloc">${lignes(x)}</div>`;
    }).join('');
    return `<div class="lv-entete">Chantons dans la voie</div><div class="lv-titre">${ch.n === 0 ? '' : ch.n + '. '}${esc(ch.titre.toLocaleUpperCase('fr-FR'))}</div>${blocs}`;
  };
  const formater = (t) => esc(t).replace(/^(Refrain\s*:?)/i, '<span class="pc-refrain">Refrain</span>').replace(/^(\d+)\.\s*/, '<span class="pc-couplet">$1</span>').replace(/\n/g, '<br>');
  // Taille du texte : la plus grande qui tient dans l'écran (ajustable avec A− / A+)
  // Taille automatique : la plus grande qui fait tenir tout le chant (ou la diapositive) dans l'écran,
  // puis le zoom (pincer à deux doigts, A− / A+) s'applique par-dessus. Double-toucher : retour à l'ajustement.
  let tailleAuto = 16, x0 = null, y0 = null;
  const appliquerZoom = () => {
    taillePx = Math.max(9, Math.min(90, tailleAuto * zoom));
    texte.style.fontSize = taillePx.toFixed(1) + 'px';
    $('#pc-ajuster').classList.toggle('cache', Math.abs(zoom - 1) < 0.02);
  };
  const ajuster = () => {
    const min = entier ? 11 : 14, max = entier ? 30 : 40;
    let lo = min, hi = max + 1;
    while (hi - lo > 0.5) {
      const m = (lo + hi) / 2; texte.style.fontSize = m + 'px';
      if (texte.scrollHeight <= scene.clientHeight - 4 && texte.scrollWidth <= scene.clientWidth) lo = m; else hi = m;
    }
    tailleAuto = lo * 0.98;
    appliquerZoom();
  };
  const afficher = () => {
    diapos = diapositivesChant(c, repeter);
    i = Math.min(i, diapos.length - 1);
    $('#pres').classList.toggle('pc-mode-entier', entier);
    if (entier) {
      texte.innerHTML = formaterLivret(c);
      $('#pc-points').innerHTML = '';
    } else {
      texte.innerHTML = `<p>${formater(diapos[i])}</p>`;
      $('#pc-points').innerHTML = diapos.map((_, k) => `<span class="${k === i ? 'actif' : ''}"></span>`).join('');
      texte.classList.remove('pc-anim'); void texte.offsetWidth; texte.classList.add('pc-anim');
    }
    $('#pc-prec').disabled = entier || i === 0;
    $('#pc-suiv').disabled = entier || i === diapos.length - 1;
    $('#pc-entier').textContent = entier ? '▤ Diapositives' : '📄 Texte entier';
    $('#pc-refrain').textContent = repeter ? '🔁 Refrain : répété' : '🔁 Refrain : une fois';
    $('#pc-refrain').classList.toggle('cache', entier || !c.strophes.some((x) => /^refrain/i.test(x)));
    scene.scrollTop = 0;
    ajuster();
  };
  const aller = (d) => { if (entier) return; const j = i + d; if (j >= 0 && j < diapos.length) { i = j; afficher(); } };
  $('#pc-prec').onclick = () => aller(-1);
  $('#pc-suiv').onclick = () => aller(1);
  scene.onclick = (e) => { if (entier) return; const r = scene.getBoundingClientRect(); aller(e.clientX - r.left < r.width / 3 ? -1 : 1); };
  $('#pc-entier').onclick = () => { entier = !entier; lsEcrire('mw-chant-vue', entier ? 'entier' : 'diapos'); afficher(); };
  $('#pc-refrain').onclick = () => { repeter = !repeter; lsEcrire('mw-chant-refrain', repeter ? 'oui' : 'non'); i = 0; afficher(); };
  const changerTaille = (d) => { zoom = Math.max(0.5, Math.min(4, zoom * (d > 0 ? 1.15 : 1 / 1.15))); appliquerZoom(); };
  $('#pc-ajuster').onclick = () => { zoom = 1; appliquerZoom(); scene.scrollTop = 0; };
  // Pincer à deux doigts pour zoomer
  let pince = null;
  const ecart = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  scene.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { pince = { d: ecart(e.touches), z: zoom }; x0 = null; } }, { passive: true });
  scene.addEventListener('touchmove', (e) => {
    if (!pince || e.touches.length !== 2) return;
    e.preventDefault();
    zoom = Math.max(0.5, Math.min(4, pince.z * ecart(e.touches) / pince.d));
    appliquerZoom();
  }, { passive: false });
  scene.addEventListener('touchend', (e) => { if (e.touches.length < 2 && pince) { pince = null; scene.dataset.glisse = '1'; setTimeout(() => delete scene.dataset.glisse, 300); } });
  let dernierTap = 0;
  scene.addEventListener('dblclick', () => { if (entier) { zoom = 1; appliquerZoom(); } });
  scene.addEventListener('touchend', (e) => { if (e.touches.length) return; const t = Date.now(); if (entier && t - dernierTap < 280) { zoom = 1; appliquerZoom(); } dernierTap = t; });
  $('#pc-moins').onclick = () => changerTaille(-1);
  $('#pc-plus').onclick = () => changerTaille(1);
  $('#pc-ecran').onclick = () => {
    const el = $('#pres');
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  };
  $('#pc-aller').onsubmit = (e) => {
    e.preventDefault();
    const n = $('#pc-n').value.trim();
    if (chants.some((x) => String(x.n) === n)) location.hash = '#/chants/' + n; else toast('Chant introuvable.');
  };
  // Glisser à gauche / à droite pour changer de diapositive
  scene.addEventListener('touchstart', (e) => { if (e.touches.length > 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  scene.addEventListener('touchend', (e) => {
    if (x0 == null || entier) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { aller(dx < 0 ? 1 : -1); scene.dataset.glisse = '1'; setTimeout(() => delete scene.dataset.glisse, 300); }
    x0 = null;
  });
  scene.addEventListener('click', (e) => { if (scene.dataset.glisse) e.stopImmediatePropagation(); }, true);
  // Clavier (PC relié à un projecteur) : flèches, espace, Page suivante/précédente
  const clavier = (e) => {
    if (!$('#pres')) return document.removeEventListener('keydown', clavier);
    if (e.target.tagName === 'INPUT') return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); aller(1); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); aller(-1); }
  };
  document.addEventListener('keydown', clavier);
  const surTaille = () => { if (!$('#pres')) return window.removeEventListener('resize', surTaille); ajuster(); };
  window.addEventListener('resize', surTaille);
  document.addEventListener('fullscreenchange', () => setTimeout(ajuster, 120));
  afficher();
}
// =========================================================
// ENSEIGNEMENT AUDIO (espace réservé, ex. Theway-musique)
// =========================================================
const dateLongue = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
// Raccourci « Enseignements » (Accueil et Musique) : dernier enseignement publié mis en avant
async function raccourciEnseignements(zone, fine = false) {
  if (!zone) return;
  try {
    // Une nouvelle publication (audio ou PDF) n'est signalée que par la notification : pas de bandeau ni de badge « Nouveau »
    if (fine) return;
    const { data: arts } = await sb.from('artistes').select('id, nom_scene').eq('enseignements', true).limit(1);
    const a = arts?.[0]; if (!a || !zone.isConnected) return;
    zone.innerHTML = `<a class="carte lien-enseignements raccourci-ens" href="#/enseignements/${a.id}">
      <span class="ens-ico">🎓</span>
      <span><b>Enseignements</b><br>
      <span class="doux petit">🎙 Audio le dimanche · 📄 PDF le mercredi</span></span>
      <span class="doux">›</span></a>`;
  } catch (_) { /* raccourci facultatif */ }
}
// ---------- « Partages du cœur » sous chaque enseignement (avec j'aime et réponses) ----------
const motPartage = (n) => (n > 1 ? 'partages du cœur' : 'partage du cœur');
async function chargerTemoignages(ens, zone, i) {
  zone.innerHTML = '<p class="doux petit">Chargement…</p>';
  const { data, error } = await sb.from('temoignages_enseignements')
    .select('id, contenu, cree_le, profil_id, reponse_a, nb_jaime, profils!profil_id(nom_complet, photo_path)')
    .eq('enseignement_id', ens.id).order('cree_le', { ascending: true }).limit(500);
  if (error) { zone.innerHTML = ''; return erreur(error); }
  const uid = etat.session?.user?.id;
  const tous = data || [];
  const { data: mesJaime } = uid && tous.length ? await sb.from('jaimes_temoignages').select('temoignage_id').eq('profil_id', uid).in('temoignage_id', tous.map((t) => t.id)) : { data: [] };
  const aime = new Set((mesJaime || []).map((x) => x.temoignage_id));
  await lireReactions('partage', tous.map((t) => t.id));
  const partages = tous.filter((t) => !t.reponse_a).reverse();          // les plus récents en haut
  const reponses = (id) => tous.filter((t) => t.reponse_a === id);        // réponses dans l'ordre
  const n = partages.length;
  ens.nb_temoignages = n;
  const b0 = $(`[data-nb-temo="${i}"]`);
  if (b0) { b0.textContent = n; b0.nextSibling.textContent = ' ' + motPartage(n) + ' · '; }
  const bloc = (t, rep) => `
    <div class="temoignage ${rep ? 'reponse-temo' : ''}" data-tid="${t.id}">
      ${avatar(t.profils?.nom_complet, t.profils?.photo_path, undefined, t.profil_id)}
      <div style="flex:1;min-width:0">
        <div><a class="auteur" href="#/membre/${t.profil_id}">${esc(t.profils?.nom_complet || 'Membre')}</a> <span class="doux petit">${momentPrecis(t.cree_le)}</span></div>
        <p class="com-texte">${texteRiche(t.contenu)}</p>
        ${zoneReac('partage', t.id)}
        <div class="actions-temo">
          ${uid ? `<button class="lien-bouton petit jaime-temo ${aime.has(t.id) ? 'aime' : ''}" data-jaime-temo="${t.id}">${aime.has(t.id) ? '♥' : '♡'} ${t.nb_jaime || ''}</button>` : (t.nb_jaime ? `<span class="doux petit">♥ ${t.nb_jaime}</span>` : '')}
          ${uid ? `<button class="lien-bouton petit" data-repondre-temo="${rep ? t.reponse_a : t.id}" data-nom="${esc(t.profils?.nom_complet || '')}">Répondre</button>` : ''}
          ${t.profil_id === uid || estAdmin() ? `<button class="lien-bouton petit" style="color:var(--doux)" data-suppr-temo="${t.id}">Supprimer</button>` : ''}
        </div>
        ${rep ? '' : `<div class="reponses-temo">${reponses(t.id).map((r) => bloc(r, true)).join('')}</div><div class="zone-rep-temo" id="rep-temo-${t.id}"></div>`}
      </div>
    </div>`;
  zone.innerHTML = `
    ${uid ? `<form class="form-commentaire form-temo"><textarea class="zone-ecrire" rows="1" maxlength="2000" placeholder="Votre partage du cœur…" required></textarea><button class="btn petit" type="submit">Envoyer</button></form>` : '<p class="doux petit"><a href="#/connexion">Connectez-vous</a> pour partager.</p>'}
    <div class="liste-temo">${partages.map((t) => bloc(t, false)).join('') || '<p class="doux petit" style="margin:8px 0 0">Aucun partage du cœur pour le moment. Soyez le premier à partager !</p>'}</div>`;
  const envoyer = async (contenu, reponseA, bouton) => {
    bouton.disabled = true;
    const { error: e2 } = await sb.from('temoignages_enseignements').insert({ enseignement_id: ens.id, profil_id: uid, contenu, reponse_a: reponseA || null });
    bouton.disabled = false;
    if (e2) return erreur(e2);
    toast(reponseA ? '✓ Réponse envoyée.' : '🙏 Merci pour votre partage du cœur !');
    chargerTemoignages(ens, zone, i);
  };
  activerAppuiLong(zone, '.temoignage[data-tid]', (el) => {
    const t = tous.find((x) => x.id === el.dataset.tid); if (!t) return;
    ouvrirBarreReac($('.com-texte', el) || el, 'partage', t.id, [
      { libelle: '↩ Répondre', faire: () => $(`[data-repondre-temo="${t.reponse_a || t.id}"]`, el)?.click() }, actionCopier(t.contenu)]);
  });
  const f = $('.form-temo', zone);
  if (f) f.onsubmit = (e) => { e.preventDefault(); const c = $('textarea', f).value.trim(); if (c) envoyer(c, null, $('button', f)); };
  zone.onclick = async (e) => {
    const j = e.target.closest('[data-jaime-temo]');
    if (j) {
      const id = j.dataset.jaimeTemo, oui = !j.classList.contains('aime');
      j.disabled = true;
      const { error: e3 } = oui ? await sb.from('jaimes_temoignages').insert({ temoignage_id: id, profil_id: uid })
        : await sb.from('jaimes_temoignages').delete().eq('temoignage_id', id).eq('profil_id', uid);
      j.disabled = false;
      if (e3 && e3.code !== '23505') return erreur(e3);
      const nb = Math.max(0, (parseInt(j.textContent.replace(/\D/g, ''), 10) || 0) + (oui ? 1 : -1));
      j.classList.toggle('aime', oui); j.textContent = (oui ? '♥ ' : '♡ ') + (nb || '');
      return;
    }
    const r = e.target.closest('[data-repondre-temo]');
    if (r) {
      const z = $('#rep-temo-' + r.dataset.repondreTemo);
      z.innerHTML = `<form class="form-commentaire form-rep-temo"><textarea class="zone-ecrire" rows="1" maxlength="2000" placeholder="Répondre à ${esc(r.dataset.nom || 'ce membre')}…" required></textarea><button class="btn petit" type="submit">Envoyer</button></form>`;
      const fr = $('form', z), ta = $('textarea', fr);
      ta.focus();
      fr.onsubmit = (ev) => { ev.preventDefault(); const c = ta.value.trim(); if (c) envoyer(c, r.dataset.repondreTemo, $('button', fr)); };
      return;
    }
    const d = e.target.closest('[data-suppr-temo]'); if (!d) return;
    if (!confirm('Supprimer ce message ? Les réponses qu\'il a reçues seront aussi supprimées.')) return;
    d.disabled = true;
    const { error: e4 } = await sb.from('temoignages_enseignements').delete().eq('id', d.dataset.supprTemo);
    if (e4) { d.disabled = false; return erreur(e4); }
    chargerTemoignages(ens, zone, i);
  };
}
async function vueEnseignements(artisteId) {
  chargement();
  // Deux onglets : 🎙 audio (dimanche) et 📄 PDF (mercredi). #/enseignements/pdf ou #/enseignements/<id>/pdf ouvre le PDF.
  let onglet = 'audio';
  try { onglet = sessionStorage.getItem('mw-ens-onglet') || 'audio'; } catch (_) {}
  if (artisteId === 'pdf') { onglet = 'pdf'; artisteId = null; }
  if (location.hash.split('/')[3] === 'pdf') onglet = 'pdf';
  // Lien d'une notification : #/enseignements/partage/<id de l'enseignement> → on ouvre ses partages du cœur
  if (artisteId === 'partage') {
    const ensId = location.hash.split('/')[3];
    const { data: en } = ensId ? await sb.from('enseignements_audio').select('artiste_id').eq('id', ensId).maybeSingle() : { data: null };
    try { if (ensId) sessionStorage.setItem('mw-ouvrir-partage', ensId); } catch (_) {}
    artisteId = en?.artiste_id || null;
    if (artisteId) history.replaceState(null, '', `#/enseignements/${artisteId}`);
  }
  let q = sb.from('artistes').select('id, nom_scene, profil_id, enseignements, pochette_enseignements').eq('enseignements', true);
  if (artisteId) q = q.eq('id', artisteId);
  const { data: arts, error } = await q.limit(1);
  if (error) throw error;
  const a = arts?.[0];
  if (!a) { vue.innerHTML = '<div class="vide"><span class="grand">🎓</span>Aucun espace « Enseignement audio » pour le moment.</div>'; return; }
  const { data: liste, error: e2 } = await sb.from('enseignements_audio').select('*').eq('artiste_id', a.id).order('cree_le', { ascending: false });
  if (e2) throw e2;
  const peutPublier = !!etat.session && (a.profil_id === etat.session.user.id || estAdmin());
  // Retour de la page de réduction du poids : on reprend le fichier réduit et le formulaire
  let fichierPret = null, formulairePret = null;
  if (/\/reprise$/.test(location.hash)) {
    try {
      const tr = await travailConversion('lire');
      if (tr?.mode === 'enseignement' && tr.fichiers?.[0]?.converti) { fichierPret = tr.fichiers[0].blob; formulairePret = tr.formulaire || {}; }
      else if (tr?.mode === 'enseignement') toast('La réduction du poids n\'a pas abouti sur cet appareil. Réduisez le fichier avec un autre logiciel (MP3 64 kb/s), puis réessayez.', true);
      if (tr?.mode === 'enseignement') await travailConversion('effacer');
    } catch (_) {}
    history.replaceState(null, '', `#/enseignements/${a.id}`);
  }
  const pochette = a.pochette_enseignements ? urlPochette(a.pochette_enseignements) : 'enseignement.jpg';
  const enPiste = (e) => ({ id: 'ens-' + e.id, ensId: e.id, titre: e.theme, audio_path: e.audio_path, duree_sec: e.duree_sec, pochette_path: a.pochette_enseignements || null, artistes: { id: a.id, nom_scene: a.nom_scene } });
  const pistes = (liste || []).map(enPiste);
  vue.innerHTML = `
    <div class="tete-album">
      <img class="pochette pochette-grande" src="${esc(pochette)}" alt="">
      <div>
        <div class="doux petit">ESPACE</div>
        <h1 style="margin:2px 0 4px">Enseignements</h1>
        <a href="#/a/${a.id}" style="color:var(--or);font-weight:600">${esc(a.nom_scene)}</a>
        <div class="doux petit" style="margin-top:4px">🎙 Audio le dimanche · 📄 PDF le mercredi</div>
      </div>
    </div>
    <div class="testaments ens-onglets"><button data-ens-onglet="audio">🎙 Audio <span>dimanche · ${pistes.length}</span></button><button data-ens-onglet="pdf">📄 PDF <span>mercredi · <b id="ens-nb-pdf">…</b></span></button></div>
    <div id="ens-zone-pdf" hidden></div>
    <div id="ens-zone-audio">
    <div class="actions" style="justify-content:flex-start">
      ${pistes.length ? '<button class="btn" id="ens-tout">▶ Tout écouter</button>' : ''}
      ${estAdmin() ? `<button class="btn secondaire" id="ens-tous-lecteurs">👂 Tous les lecteurs</button>` : ''}
      ${peutPublier ? `<button class="btn secondaire" id="ens-pochette">🖼 ${a.pochette_enseignements ? 'Changer la pochette' : 'Mettre une pochette'}</button><input type="file" id="ens-fichier-pochette" accept="image/jpeg,image/png,image/webp" hidden>` : ''}
    </div>
    ${peutPublier ? `<details class="carte" id="ens-ajout" ${pistes.length && !fichierPret ? '' : 'open'}>
      <summary><b>＋ Publier un nouvel enseignement</b></summary>
      <label for="ens-audio">Fichier audio ou vidéo</label>
      ${fichierPret ? `<div class="note-paiement" id="ens-pret">✓ Fichier réduit et prêt : <b>${(fichierPret.size / 1048576).toFixed(1).replace('.', ',')} Mo</b>. Vérifiez le thème et les dates, puis publiez.</div>` : ''}
      <input type="file" id="ens-audio" accept="audio/*,video/*,.mp3,.m4a,.aac,.ogg,.wav,.mpeg,.wma,.amr,.opus,.flac,.mp4,.mov,.3gp,.webm,.mkv">
      <p class="doux petit" style="margin:4px 0 0">Tout format accepté, <b>vidéo MP4 comprise : seul le son est gardé</b>. Un fichier trop lourd (plus de 25 Mo) ou dans un format non lu est <b>réduit automatiquement</b> en MP3 voix avant l'envoi (environ 1 h 45 pour 50 Mo).</p>
      <label for="ens-theme">Thème *</label>
      <input id="ens-theme" maxlength="200" placeholder="Ex. : La foi qui agit" value="${esc(formulairePret?.theme || '')}">
      <div class="deux-colonnes">
        <div><label for="ens-date-qg">Date du QG</label><input type="date" id="ens-date-qg" value="${esc(formulairePret?.date_qg || '')}"></div>
        <div><label for="ens-date-kin">Date de Kinshasa</label><input type="date" id="ens-date-kin" value="${esc(formulairePret?.date_kinshasa || '')}"></div>
      </div>
      <div class="progression cache" id="ens-prog"><div></div></div>
      <p class="doux petit cache" id="ens-etat"></p>
      <button class="btn plein" id="ens-publier">Publier l'enseignement</button>
    </details>` : ''}
    <div class="liste" id="ens-liste">${pistes.map((t, i) => { const e = liste[i]; return `
      <div class="ligne-titre ligne-ens" data-id="${t.id}">
        <button class="lt-play" data-jouer="${t.id}" data-jouer-ens="${i}" aria-label="Écouter">${etat.enCours?.id === t.id && !audio.paused ? "❚❚" : "▶"}</button>
        <div class="lt-infos">
          <span class="lt-titre" style="white-space:normal">${esc(e.theme)}</span>
          <span class="lt-artiste">QG : ${dateLongue(e.date_qg)} · Kinshasa : ${dateLongue(e.date_kinshasa)}</span>
          <span class="lt-artiste">${e.duree_sec ? dureeLongue(e.duree_sec) + ' · ' : ''}publié le ${dateCourte(e.cree_le)}${e.nb_ecoutes ? ' · ' + e.nb_ecoutes + ' écoute' + (e.nb_ecoutes > 1 ? 's' : '') : ''}${peutPublier ? (estAdmin() ? ` · <button class="lien-bouton petit" data-lecteurs-ens="${i}">👂 ${e.nb_lecteurs || 0} lecteur${e.nb_lecteurs > 1 ? 's' : ''} ›</button>` : ` · ${e.nb_lecteurs || 0} lecteur${e.nb_lecteurs > 1 ? 's' : ''}`) : ''}</span>
        </div>
        ${peutPublier ? `<button class="lien-bouton petit" style="color:var(--rouge)" data-suppr-ens="${i}">Supprimer</button>` : ''}
      </div>
      <div class="ens-temo-bloc">
        <button class="temo-bouton" data-temo="${i}">💛 <b data-nb-temo="${i}">${e.nb_temoignages || 0}</b> ${motPartage(e.nb_temoignages || 0)} · <span class="temo-action">Lire et partager</span></button>
        <div class="zone-temo cache" id="temo-${i}"></div>
      </div>`; }).join('') || '<div class="vide"><span class="grand">🎓</span>Aucun enseignement publié pour le moment.</div>'}</div>
    </div>`;
  const montrerOnglet = (o) => {
    onglet = o;
    $$('[data-ens-onglet]').forEach((b) => b.classList.toggle('actif', b.dataset.ensOnglet === o));
    $('#ens-zone-audio').hidden = o !== 'audio'; $('#ens-zone-pdf').hidden = o !== 'pdf';
    try { sessionStorage.setItem('mw-ens-onglet', o); } catch (_) {}
  };
  $$('[data-ens-onglet]').forEach((b) => b.onclick = () => montrerOnglet(b.dataset.ensOnglet));
  montrerOnglet(onglet);
  history.replaceState(null, '', `#/enseignements/${a.id}`);
  enseignementsPdf(a, peutPublier);

  const ecouter = (i) => { etat.file = pistes; jouer(pistes[i]); };   // l'écoute est comptée dans jouer()
  $('#ens-tout')?.addEventListener('click', () => ecouter(0));
  $('#ens-tous-lecteurs')?.addEventListener('click', () => nomsLecteursEnseignement({ artiste: a.id, titre: `Tous les enseignements de ${a.nom_scene}` }));
  // Ouvrir directement les partages du cœur d'un enseignement (venu d'une notification)
  setTimeout(() => {
    let cible = null; try { cible = sessionStorage.getItem('mw-ouvrir-partage'); sessionStorage.removeItem('mw-ouvrir-partage'); } catch (_) {}
    const k = cible ? liste.findIndex((x) => x.id === cible) : -1;
    const bt = k >= 0 ? $(`[data-temo="${k}"]`) : null;
    if (bt) { bt.click(); centrerEcran(bt.closest('.ens-temo-bloc') || bt, { surligner: false }); }
  }, 300);
  $('#ens-liste').onclick = async (e) => {
    const tb = e.target.closest('[data-temo]');
    if (tb) {
      const i = Number(tb.dataset.temo), zone = $('#temo-' + i);
      const ouvert = !zone.classList.toggle('cache');
      $('.temo-action', tb).textContent = ouvert ? 'Fermer' : 'Lire et partager';
      if (ouvert) chargerTemoignages(liste[i], zone, i);
      return;
    }
    const lec = e.target.closest('[data-lecteurs-ens]');
    if (lec) { const x = liste[Number(lec.dataset.lecteursEns)]; return nomsLecteursEnseignement({ id: x.id, titre: `« ${x.theme} »` }); }
    const j = e.target.closest('[data-jouer-ens]'), d = e.target.closest('[data-suppr-ens]');
    if (j) {
      const i = Number(j.dataset.jouerEns);
      if (etat.enCours?.id === pistes[i].id) return basculerLecture();
      return ecouter(i);
    }
    if (d) {
      const x = liste[Number(d.dataset.supprEns)];
      if (!confirm(`Supprimer définitivement l'enseignement « ${x.theme} » ?`)) return;
      d.disabled = true;
      const { error: e3 } = await sb.from('enseignements_audio').delete().eq('id', x.id);
      if (e3) { d.disabled = false; return erreur(e3); }
      await sb.storage.from('audio').remove([x.audio_path]);
      toast('Enseignement supprimé.');
      vueEnseignements(a.id);
    }
  };
  rafraichirLignes();

  // Pochette de l'espace : reprise par tous les enseignements
  // Thème proposé par défaut : le nom du fichier audio (modifiable)
  let themeAuto = '';
  $('#ens-audio')?.addEventListener('change', (e) => {
    const f = e.target.files[0], champ = $('#ens-theme'); if (!f || !champ) return;
    const nom = (f.name || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (nom && (!champ.value.trim() || champ.value.trim() === themeAuto)) { champ.value = nom; themeAuto = nom; }
  });
  $('#ens-pochette')?.addEventListener('click', () => $('#ens-fichier-pochette').click());
  $('#ens-fichier-pochette')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const b = $('#ens-pochette'); b.disabled = true; b.textContent = 'Envoi de la pochette…';
    try {
      const img = await preparerPhoto(f);
      const chemin = `${etat.session.user.id}/enseignements-${Date.now()}.jpg`;
      const up = await sb.storage.from('pochettes').upload(chemin, img, { contentType: img.type || 'image/jpeg' });
      if (up.error) throw up.error;
      const { error: e4 } = await sb.from('artistes').update({ pochette_enseignements: chemin }).eq('id', a.id);
      if (e4) { sb.storage.from('pochettes').remove([chemin]); throw e4; }
      toast('✓ Pochette mise à jour : tous les enseignements la reprennent.');
      vueEnseignements(a.id);
    } catch (err) { b.disabled = false; b.textContent = '🖼 Changer la pochette'; erreur(err); }
  });

  // Publication d'un enseignement
  $('#ens-publier')?.addEventListener('click', async () => {
    const f = $('#ens-audio').files[0] || fichierPret, theme = $('#ens-theme').value.trim();
    if (!f) return toast('Choisissez le fichier audio ou vidéo.', true);
    if (!theme) { $('#ens-theme').focus(); return toast('Indiquez le thème de l\'enseignement.', true); }
    const extF = ((f.name || 'audio.mp3').split('.').pop() || '').toLowerCase();
    // Trop lourd ou format non accepté par le serveur → réduction automatique en MP3 voix, puis retour ici
    if (f !== fichierPret && (f.size > 25 * 1024 * 1024 || !['mp3', 'm4a', 'aac'].includes(extF))) {
      if (f.size > 400 * 1024 * 1024) return toast('Fichier beaucoup trop lourd (plus de 400 Mo).', true);
      toast(`Fichier de ${(f.size / 1048576).toFixed(0)} Mo : réduction automatique du poids…`);
      await travailConversion('ecrire', { mode: 'enseignement', reglages: 'voix', retour: `index.html#/enseignements/${a.id}/reprise`, cree_le: Date.now(),
        fichiers: [{ nom: f.name || 'enseignement.mp3', blob: f, aConvertir: true }],
        formulaire: { theme, date_qg: $('#ens-date-qg').value || null, date_kinshasa: $('#ens-date-kin').value || null } });
      location.href = 'convertir.html';
      return;
    }
    if (f.size > 50 * 1024 * 1024) return toast('Même réduit, le fichier dépasse 50 Mo : coupez l\'enseignement en deux parties.', true);
    const b = $('#ens-publier'), prog = $('#ens-prog'), info = $('#ens-etat');
    b.disabled = true; prog.classList.remove('cache'); info.classList.remove('cache');
    const avancer = (x, msg) => { prog.firstElementChild.style.width = Math.round(x * 100) + '%'; info.textContent = msg; };
    try {
      avancer(0.03, 'Lecture du fichier…');
      // Durée lue sans décoder tout le fichier (léger, même pour 1 heure d'audio)
      const dureeSec = await new Promise((ok) => {
        const el = new Audio(); const u = URL.createObjectURL(f);
        el.preload = 'metadata'; el.src = u;
        el.onloadedmetadata = () => { URL.revokeObjectURL(u); ok(isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration) : null); };
        el.onerror = () => { URL.revokeObjectURL(u); ok(null); };
        setTimeout(() => ok(null), 15000);
      });
      const ext = ['mp3', 'm4a', 'aac'].includes(extF) ? extF : 'mp3';
      const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' ? 'audio/mp4' : 'audio/aac';
      const chemin = `${etat.session.user.id}/enseignement-${Date.now()}.${ext}`;
      await envoyerFichier('audio', chemin, f, type, (x, detail) => { if (x !== null) avancer(0.05 + x * 0.9, `Envoi de l'audio${detail ? ' : ' + detail : '…'}`); });
      avancer(0.97, 'Publication…');
      const { error: e5 } = await sb.from('enseignements_audio').insert({ artiste_id: a.id, theme, audio_path: chemin, duree_sec: dureeSec,
        date_qg: $('#ens-date-qg').value || null, date_kinshasa: $('#ens-date-kin').value || null });
      if (e5) { sb.storage.from('audio').remove([chemin]); throw e5; }
      avancer(1, 'Publié ✓');
      toast('✓ Enseignement publié : les membres sont prévenus.');
      vueEnseignements(a.id);
    } catch (err) { b.disabled = false; prog.classList.add('cache'); info.classList.add('cache'); erreur(err); }
  });
}

// ---------- 📄 Enseignements en PDF (le mercredi) : lire, télécharger, partager vers WhatsApp ----------
const urlPdf = (chemin) => sb.storage.from('enseignements-pdf').getPublicUrl(chemin).data.publicUrl;
const tailleMo = (o) => o ? (o / 1048576 < 1 ? Math.max(1, Math.round(o / 1024)) + ' Ko' : (o / 1048576).toFixed(1).replace('.', ',') + ' Mo') : '';
function prochainMercredi() {
  const d = new Date(jourKinshasa() + 'T12:00:00'); const ecart = (3 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + ecart); return d.toISOString().slice(0, 10);
}
const nomFichierPdf = (e) => ('MongongoWay - ' + e.theme).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) + '.pdf';
async function fichierPdf(e) {
  const r = await fetch(urlPdf(e.pdf_path)); if (!r.ok) throw new Error('Fichier PDF introuvable.');
  return new File([await r.blob()], nomFichierPdf(e), { type: 'application/pdf' });
}
async function enseignementsPdf(a, peutPublier) {
  const zone = $('#ens-zone-pdf'); if (!zone) return;
  const { data: liste, error } = await sb.from('enseignements_pdf').select('*').eq('artiste_id', a.id).order('cree_le', { ascending: false });
  if (error) { zone.innerHTML = `<p class="doux">${esc(error.message)}</p>`; return; }
  const nb = $('#ens-nb-pdf'); if (nb) nb.textContent = liste.length;
  zone.innerHTML = `
    ${peutPublier ? `<details class="carte" id="pdf-ajout" ${liste.length ? '' : 'open'}>
      <summary><b>＋ Publier un enseignement PDF</b></summary>
      <label for="pdf-fichier">Fichier PDF</label>
      <input type="file" id="pdf-fichier" accept="application/pdf,.pdf">
      <p class="doux petit" style="margin:4px 0 0">PDF uniquement, 25 Mo au plus. Les membres reçoivent une notification.</p>
      <label for="pdf-theme">Thème *</label>
      <input id="pdf-theme" maxlength="200" placeholder="Ex. : La prière persévérante">
      <label for="pdf-date">Mercredi du</label>
      <input type="date" id="pdf-date" value="${prochainMercredi()}">
      <div class="progression cache" id="pdf-prog"><div></div></div>
      <p class="doux petit cache" id="pdf-etat"></p>
      <button class="btn plein" id="pdf-publier">Publier le PDF</button>
    </details>` : ''}
    <div class="liste" id="pdf-liste">${liste.map((e, i) => `
      <div class="ligne-pdf">
        <div class="pdf-ico">PDF</div>
        <div class="pdf-infos">
          <b>${esc(e.theme)}</b>
          <span class="doux petit">${e.date_mercredi ? 'Mercredi ' + dateLongue(e.date_mercredi) : 'Publié le ' + dateCourte(e.cree_le)}${e.nb_pages ? ' · ' + e.nb_pages + ' page' + (e.nb_pages > 1 ? 's' : '') : ''}${e.taille ? ' · ' + tailleMo(e.taille) : ''}</span>
          ${peutPublier ? `<span class="doux petit">📖 ${e.nb_lectures} lecture${e.nb_lectures > 1 ? 's' : ''} · 📤 ${e.nb_partages} partage${e.nb_partages > 1 ? 's' : ''}</span>` : ''}
          <div class="pdf-actions">
            <button class="btn petit" data-pdf-lire="${i}">📖 Lire</button>
            <button class="btn secondaire petit pdf-wa" data-pdf-wa="${i}">🟢 WhatsApp</button>
            <button class="btn secondaire petit" data-pdf-dl="${i}">⬇ Télécharger</button>
            ${peutPublier ? `<button class="lien-bouton petit" style="color:var(--rouge)" data-pdf-suppr="${i}">Supprimer</button>` : ''}
          </div>
        </div>
      </div>`).join('') || '<div class="vide"><span class="grand">📄</span>Aucun enseignement PDF pour le moment.</div>'}</div>`;

  const compter = (e, genre) => { if (etat.session) sb.rpc('compter_enseignement_pdf', { p_id: e.id, p_genre: genre }).then(() => {}); };
  $('#pdf-liste').onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const k = (x) => liste[Number(b.dataset[x])];
    if (b.dataset.pdfLire) { const e = k('pdfLire'); compter(e, 'lecture'); window.open(urlPdf(e.pdf_path), '_blank', 'noopener'); return; }
    if (b.dataset.pdfDl || b.dataset.pdfWa) {
      const e = k(b.dataset.pdfDl ? 'pdfDl' : 'pdfWa'), texte = b.textContent;
      b.disabled = true; b.textContent = 'Préparation…';
      try {
        const f = await fichierPdf(e);
        if (b.dataset.pdfDl) {
          const u = URL.createObjectURL(f), l = document.createElement('a');
          l.href = u; l.download = f.name; document.body.appendChild(l); l.click(); l.remove();
          setTimeout(() => URL.revokeObjectURL(u), 60000);
          compter(e, 'lecture'); toast('⬇ PDF enregistré dans les téléchargements.');
        } else {
          const message = `📄 Enseignement du mercredi : « ${e.theme} »\nPartagé depuis MongongoWay ${URL_APPLI}`;
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            try { await navigator.share({ files: [f], title: e.theme, text: message }); compter(e, 'partage'); }
            catch (x) { if (x?.name !== 'AbortError') throw x; }
          } else {
            // Appareil sans partage de fichier : on envoie le lien du PDF dans WhatsApp
            window.open('https://wa.me/?text=' + encodeURIComponent(message + '\n' + urlPdf(e.pdf_path)), '_blank', 'noopener');
            compter(e, 'partage');
          }
        }
      } catch (x) { erreur(x); }
      b.disabled = false; b.textContent = texte;
      return;
    }
    if (b.dataset.pdfSuppr) {
      const e = k('pdfSuppr');
      if (!confirm(`Supprimer définitivement l'enseignement PDF « ${e.theme} » ?`)) return;
      b.disabled = true;
      const { error: e3 } = await sb.from('enseignements_pdf').delete().eq('id', e.id);
      if (e3) { b.disabled = false; return erreur(e3); }
      await sb.storage.from('enseignements-pdf').remove([e.pdf_path]);
      toast('Enseignement PDF supprimé.');
      enseignementsPdf(a, peutPublier);
    }
  };

  let themeAuto = '';
  $('#pdf-fichier')?.addEventListener('change', (ev) => {
    const f = ev.target.files[0], champ = $('#pdf-theme'); if (!f || !champ) return;
    const nom = (f.name || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (nom && (!champ.value.trim() || champ.value.trim() === themeAuto)) { champ.value = nom; themeAuto = nom; }
  });
  $('#pdf-publier')?.addEventListener('click', async () => {
    const f = $('#pdf-fichier').files[0], theme = $('#pdf-theme').value.trim();
    if (!f) return toast('Choisissez le fichier PDF.', true);
    if (!/\.pdf$/i.test(f.name || '') && f.type !== 'application/pdf') return toast('Ce fichier n\'est pas un PDF.', true);
    if (f.size > 25 * 1024 * 1024) return toast('PDF trop lourd (plus de 25 Mo).', true);
    if (!theme) { $('#pdf-theme').focus(); return toast('Indiquez le thème de l\'enseignement.', true); }
    const b = $('#pdf-publier'), prog = $('#pdf-prog'), info = $('#pdf-etat');
    b.disabled = true; prog.classList.remove('cache'); info.classList.remove('cache');
    const avancer = (x, msg) => { prog.firstElementChild.style.width = Math.round(x * 100) + '%'; info.textContent = msg; };
    try {
      avancer(0.03, 'Lecture du fichier…');
      const octets = new Uint8Array(await f.arrayBuffer());
      if (String.fromCharCode(...octets.slice(0, 5)) !== '%PDF-') throw new Error('Ce fichier n\'est pas un vrai PDF.');
      // Nombre de pages (quand il est lisible dans le fichier)
      let nbPages = null;
      try { const t = new TextDecoder('latin1').decode(octets); const m = [...t.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)].map((x) => +x[1]); if (m.length) nbPages = Math.max(...m); } catch (_) {}
      const chemin = `${etat.session.user.id}/enseignement-${Date.now()}.pdf`;
      const fichier = new File([octets], 'enseignement.pdf', { type: 'application/pdf' });
      await envoyerFichier('enseignements-pdf', chemin, fichier, 'application/pdf', (x) => { if (x !== null) avancer(0.05 + x * 0.9, 'Envoi du PDF…'); });
      avancer(0.97, 'Publication…');
      const { error: e5 } = await sb.from('enseignements_pdf').insert({ artiste_id: a.id, theme, pdf_path: chemin, taille: f.size, nb_pages: nbPages, date_mercredi: $('#pdf-date').value || null });
      if (e5) { sb.storage.from('enseignements-pdf').remove([chemin]); throw e5; }
      avancer(1, 'Publié ✓');
      toast('✓ Enseignement PDF publié : les membres sont prévenus.');
      enseignementsPdf(a, peutPublier);
    } catch (err) { b.disabled = false; prog.classList.add('cache'); info.classList.add('cache'); erreur(err); }
  });
}

async function vuePageArtiste(id) {
  chargement();
  const [{ data: a, error }, { data: titres, error: e2 }] = await Promise.all([
    sb.from('artistes').select('id, nom_scene, type, biographie, profil_id, enseignements').eq('id', id).maybeSingle(),
    sb.from('titres').select('id, titre, genre, album, piste, pochette_path, audio_path, video_path, duree_sec, publie_le, artistes(id, nom_scene)')
      .eq('artiste_id', id).eq('statut', 'publie')
  ]);
  if (error) throw error;
  if (e2) throw e2;
  if (!a) { vue.innerHTML = '<div class="vide">Artiste introuvable.</div>'; return; }
  const types = { solo: 'Artiste solo', groupe: 'Groupe', chorale: 'Chorale' };
  // Albums : par nom, pistes dans l'ordre ; « Singles » à la fin
  const groupes = {};
  (titres || []).forEach((t) => { (groupes[t.album || ''] ||= []).push(t); });
  const noms = Object.keys(groupes).sort((x, y) => (x === '') - (y === '') || x.localeCompare(y, 'fr'));
  noms.forEach((n) => groupes[n].sort((x, y) => (x.piste || 999) - (y.piste || 999) || new Date(x.publie_le) - new Date(y.publie_le)));
  const ordre = noms.flatMap((n) => groupes[n]);
  const abo = estAbonne() || artisteGratuit(a.id);
  const verrou = abo ? '' : ' 🔒';

  vue.innerHTML = `
    <div class="profil-tete">
      <div class="avatar">${esc(a.nom_scene.charAt(0).toUpperCase())}</div>
      <div><h1 style="margin:0">${esc(a.nom_scene)}</h1><div class="doux">${types[a.type] || ''} · ${ordre.length} titre${ordre.length > 1 ? 's' : ''}</div></div>
    </div>
    ${a.biographie ? `<p class="doux">${esc(a.biographie)}</p>` : ''}
    ${a.enseignements ? `<a class="carte lien-enseignements" href="#/enseignements/${a.id}"><span class="ens-ico">🎓</span><span><b>Enseignements</b><br><span class="doux petit">🎙 Audio le dimanche · 📄 PDF le mercredi</span></span><span class="doux">›</span></a>` : ''}
    <div class="actions" style="justify-content:flex-start">
      <button class="btn" data-tout="audio">▶ Tout écouter dans l'ordre${verrou}</button>
      ${ordre.some((t) => t.video_path) ? `<button class="btn secondaire" data-tout="video">▶ Clips à la suite${verrou}</button>` : ''}
      ${ordre.length > 1 ? `<button class="btn secondaire" data-tout="hasard">🔀 Au hasard</button>` : ''}
      ${ordre.filter((t) => t.video_path).length > 1 ? `<button class="btn secondaire" data-tout="clips-hasard">🔀 Clips au hasard${verrou}</button>` : ''}
      ${a.profil_id !== etat.session.user.id ? `<button class="btn secondaire" data-soutenir>♥ Soutenir</button><a class="btn secondaire" href="#/messages/${a.profil_id}/artiste/${a.id}">✉ Message</a>` : ''}
    </div>
    ${artisteGratuit(a.id) ? '<p class="note-paiement">🎁 Tous les titres de cet artiste sont offerts : écoute dans l\'ordre, clips à la suite et téléchargements gratuits pour tous.</p>' : ''}
    ${!abo && !MODE_PLAY ? '<p class="doux petit">Sans abonnement, la lecture se poursuit au hasard. <a href="#/abonnement">S\'abonner</a> pour écouter dans l\'ordre et enchaîner les clips.</p>' : ''}
    ${noms.map((n) => `
      <h2>${n ? esc(n) : 'Singles'} ${abo ? `<button class="lien-bouton petit" data-album="${esc(n)}" style="margin-left:6px">▶ Lire</button>` : ''}${groupes[n].length > 1 ? `<button class="lien-bouton petit" data-album-hasard="${esc(n)}" style="margin-left:6px">🔀 Au hasard</button>` : ''}</h2>
      <div class="liste" data-groupe="${esc(n)}">${groupes[n].map(ligneTitre).join('')}</div>`).join('') || '<div class="vide">Aucun titre publié pour le moment.</div>'}`;

  $$('.liste[data-groupe]').forEach((l) => {
    brancherLignes(l);
    // Un abonné qui lance un titre continue dans l'ordre de l'artiste
    l.addEventListener('click', () => { if (abo) etat.file = ordre; }, true);
  });
  etat.file = ordre;
  vue.querySelectorAll('[data-tout]').forEach((b) => b.onclick = () => {
    if (b.dataset.tout === 'hasard') { etat.file = melanger(ordre.filter((t) => t.audio_path || t.video_path)); if (etat.file[0]) jouer(etat.file[0]); return; }
    if (!abo) { location.hash = '#/abonnement'; return toast('Fonction réservée aux abonnés.'); }
    if (b.dataset.tout === 'clips-hasard') { const clips = melanger(ordre.filter((t) => t.video_path)); if (clips[0]) regarderClips(clips, 0); return; }
    if (b.dataset.tout === 'audio') { etat.file = ordre; if (ordre[0]) jouer(ordre[0]); }
    else { const clips = ordre.filter((t) => t.video_path); if (clips[0]) regarderClips(clips, 0); }
  });
  vue.querySelectorAll('[data-album-hasard]').forEach((b) => b.onclick = () => {
    etat.file = melanger((groupes[b.dataset.albumHasard] || []).filter((t) => t.audio_path || t.video_path));
    if (etat.file[0]) jouer(etat.file[0]);
  });
  vue.querySelectorAll('[data-album]').forEach((b) => b.onclick = () => {
    etat.file = groupes[b.dataset.album] || [];
    if (etat.file[0]) jouer(etat.file[0]);
  });
  $('[data-soutenir]')?.addEventListener('click', () => modaleSoutien(a));
}

// Lecteur de clips plein écran : vidéo après vidéo (abonnés)
async function regarderClips(clips, index) {
  const t = clips[index];
  if (!t) return fermerModale();
  audio.pause();
  try {
    let src = null;
    try { const b = await lireHorsLigne(`/hors-ligne-video/${t.id}`); if (b) src = URL.createObjectURL(b); } catch (_) {}
    if (!src) {
      const { data, error } = await sb.storage.from('videos').createSignedUrl(t.video_path, 60 * 60 * 3);
      if (error) throw error;
      src = data.signedUrl;
    }
    ouvrirModale(`
      <div class="doux petit">${index + 1} / ${clips.length}${titreLibre(t) ? ' · clips à la suite' : ''}</div>
      <h2 style="margin:4px 0 10px">${esc(t.titre)} <span class="doux petit">· ${esc(t.artistes?.nom_scene || '')}</span></h2>
      <video id="clip-plein" class="video-adaptee" src="${esc(src)}" controls controlslist="nodownload" disablepictureinpicture autoplay playsinline></video>
      <div class="actions">
        <button class="btn secondaire petit" id="clip-prec" ${index === 0 ? 'disabled' : ''}>⏮ Précédent</button>
        <button class="btn secondaire petit" data-fermer>Fermer</button>
        <button class="btn petit" id="clip-suiv" ${index >= clips.length - 1 ? 'disabled' : ''}>Suivant ⏭</button>
      </div>`);
    sb.rpc('compter_ecoute', { p_titre_id: t.id }).then(() => {});
    const v = $('#clip-plein');
    v.onended = () => {
      if (!titreLibre(t)) return toast('Abonnez-vous pour enchaîner les clips automatiquement.');
      regarderClips(clips, index + 1);
    };
    $('#clip-prec').onclick = () => regarderClips(clips, index - 1);
    $('#clip-suiv').onclick = () => regarderClips(clips, index + 1);
  } catch (e) { erreur(e); }
}

// =========================================================
// ABONNEMENT
// =========================================================
async function vueAbonnement() {
  await chargerProfil();
  const abo = estAbonne();
  if (MODE_PLAY) {
    vue.innerHTML = `<div class="banniere"><h1>Premium</h1>
      <p>${estAdmin() && !etat.finAbo ? 'En tant qu\'administrateur, vous avez accès à tout.' : abo ? `Votre accès Premium est actif jusqu'au <b>${dateCourte(etat.finAbo)}</b> : écoute dans l'ordre, clips à la suite et téléchargements.` : 'Écoute gratuite de tous les titres, en lecture aléatoire.'}</p></div>`;
    return;
  }
  const avantages = [
    'Écoute dans l\'ordre : par artiste ou par album',
    'Clips vidéo à la suite, sans interruption',
    'Téléchargements audio et vidéo gratuits',
    'Écoute hors ligne de tous les titres enregistrés'
  ];
  vue.innerHTML = `
    <div class="banniere">
      <h1>Abonnement Premium</h1>
      <p>${estAdmin() && !etat.finAbo ? 'En tant qu\'administrateur, vous avez accès à tout : écoute dans l\'ordre, albums, clips à la suite et téléchargements.' : abo ? `Votre abonnement est actif jusqu'au <b>${dateCourte(etat.finAbo)}</b>.` : 'Sans abonnement : écoute gratuite en lecture aléatoire, téléchargements payants.'}</p>
    </div>
    <div class="carte">
      <h3>Avec Premium</h3>
      ${avantages.map((x) => `<div style="display:flex;gap:10px;margin-top:8px"><span style="color:var(--or)">✓</span><span>${x}</span></div>`).join('')}
    </div>
    <h2>Choisir une formule</h2>
    ${Object.entries(FORMULES).map(([k, f]) => {
      const prix = prixFormule(k);
      const parMois = ` · soit ${montant(prix / (k === 'annuel' ? 12 : 3))} par mois`;
      return `<div class="carte" style="display:flex;align-items:center;gap:12px">
        <div style="flex:1"><h3>${f.nom}</h3><div class="doux petit">${montant(prix)}${parMois}</div></div>
        <button class="btn petit" data-formule="${k}">${abo ? 'Prolonger' : 'S\'abonner'}</button>
      </div>`;
    }).join('')}
    <h2>Dossier professionnel et recrutement · gratuit</h2>
    <div class="grille-formules">
      <div class="carte formule">
        <h3>💼 Je cherche un emploi</h3>
        <p class="doux petit">Votre dossier (CV, photos, compétences) est visible gratuitement par tous les membres et vous fait apparaître dans le Carnet de références.</p>
        <a class="btn secondaire plein" href="#/pro" style="margin-top:10px">Mon dossier professionnel</a>
      </div>
      <div class="carte formule">
        <h3>🔎 Je recrute</h3>
        <p class="doux petit">Une fois validé par l'administrateur, consultez gratuitement les dossiers des candidats et contactez-les par message.</p>
        <a class="btn secondaire plein" href="#/recruteur" style="margin-top:10px">Espace recruteur</a>
      </div>
    </div>
    <div class="carte">
      <h3>💼 Espace Affaires · gratuit pour tous les membres</h3>
      ${['📢 Appels d\'offres', '🧑‍💼 Offres d\'emploi', '🎓 Expertise et conseils', '🏗 Marchés et services', '🛒 Ventes et achats'].map((x) => `<div style="display:flex;gap:10px;margin-top:8px"><span style="color:var(--or)">✓</span><span>${x}</span></div>`).join('')}
      <a class="btn plein" href="#/affaires" style="margin-top:12px">Ouvrir l'espace Affaires</a>
    </div>
    <p class="doux petit">Les formules du dossier et du recruteur sont un soutien aux concepteurs. À l'échéance, un rappel est envoyé et le dossier repasse en « Moi uniquement ».</p>`;
  vue.querySelectorAll('[data-formule]').forEach((b) => b.onclick = () => {
    const k = b.dataset.formule;
    modalePaiement({ titre: `Abonnement ${FORMULES[k].nom}`, formule: k, prix_telechargement: prixFormule(k), devise: 'USD' }, 'abonnement');
  });
}

// =========================================================
// FIL : ACTUALITÉS ET ÉVÉNEMENTS (validés par l'administrateur)
// =========================================================
const urlImagePub = (p) => (p ? sb.storage.from('publications').getPublicUrl(p).data.publicUrl : '');
const dateEvenement = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' à ' + new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
// Texte d'une publication : retours à la ligne, et **gras** / *italique* écrits comme sur WhatsApp
// Mise en forme d'un morceau de texte sans lien : **gras**, *gras*, _italique_, retours à la ligne
const formaterTexte = (t) => esc(t || '').replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s.,;:!?)]|$)/gm, '$1<b>$2</b>').replace(/(^|[\s(])_([^_\n]+?)_(?=[\s.,;:!?)]|$)/gm, '$1<i>$2</i>').replace(/\n/g, '<br>');
// Texte d'une publication : mise en forme + adresses web cliquables (ouvertes à l'extérieur)
const texteRiche = (t) => {
  const morceaux = String(t || '').split(/(https?:\/\/[^\s<>"]+)/g);
  return morceaux.map((m, i) => {
    if (i % 2 === 0) return formaterTexte(m);
    const url = m.replace(/[.,;:!?)\]]+$/, ''), reste = m.slice(url.length);
    const court = url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48) + (url.replace(/^https?:\/\/(www\.)?/, '').length > 48 ? '…' : '');
    return `<a class="lien-texte" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(court)}</a>${esc(reste)}`;
  }).join('');
};
// Aperçu YouTube sous le texte quand la publication contient un lien YouTube
const apercuYoutube = (t) => {
  const m = String(t || '').match(/https?:\/\/[^\s<>"]+/g) || [];
  const id = m.map((u) => extraireYoutube(u)).find(Boolean);
  return id ? `<a class="apercu-yt" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer"><img src="${miniatureYoutube(id)}" alt="" loading="lazy"><span class="apercu-yt-play">▶</span><span class="apercu-yt-txt">Regarder sur YouTube</span></a>` : '';
};

// Minuit (début de la journée en cours) à l'heure de Kinshasa
function debutDuJour() {
  const ici = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Kinshasa' }));
  const ecart = new Date() - ici;  // différence entre l'heure du téléphone et celle de Kinshasa
  ici.setHours(0, 0, 0, 0);
  return new Date(ici.getTime() + ecart);
}
// Jour (à l'heure de Kinshasa) d'une date, sous forme de nombre de jours depuis aujourd'hui
function joursDepuisAujourdhui(d) {
  const jour = (x) => { const k = new Date(new Date(x).toLocaleString('en-US', { timeZone: 'Africa/Kinshasa' })); k.setHours(0, 0, 0, 0); return k; };
  return Math.round((jour(d) - jour(new Date())) / 864e5);
}
function compteARebours(d) {
  const n = joursDepuisAujourdhui(d);
  if (n <= 0) {
    const min = Math.round((new Date(d) - Date.now()) / 60000);
    if (min <= 0) return 'En cours ou terminé aujourd\'hui';
    return min < 60 ? `Dans ${min} min` : `Dans ${Math.floor(min / 60)} h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;
  }
  if (n === 1) return 'Demain';
  if (n < 7) return `Dans ${n} jours`;
  if (n < 14) return 'Dans 1 semaine';
  if (n < 31) return `Dans ${Math.floor(n / 7)} semaines`;
  return `Dans ${Math.round(n / 30)} mois`;
}
// =========================================================
// PARTENAIRES (sponsors) : encart dans le fil, mention sur la Bible, page « Nos partenaires »
// =========================================================
const FORMULES_PART = { or: { nom: 'Or', rang: 0 }, argent: { nom: 'Argent', rang: 1 }, bronze: { nom: 'Bronze', rang: 2 }, evenement: { nom: 'Événement', rang: 3 } };
const partenairesCache = { liste: null, quand: 0 };
async function chargerPartenaires(force = false) {
  if (!force && partenairesCache.liste && Date.now() - partenairesCache.quand < 5 * 60000) return partenairesCache.liste;
  const auj = dateKin();
  const { data } = await sb.from('partenaires').select('*').eq('actif', true).lte('debut', auj).gte('fin', auj);
  partenairesCache.liste = data || []; partenairesCache.quand = Date.now();
  return partenairesCache.liste;
}
const logoPartenaire = (p) => (p.logo_path ? sb.storage.from('partenaires').getPublicUrl(p.logo_path).data.publicUrl : '');
function lienContactPartenaire(p) {
  const v = String(p.contact_valeur || '').trim();
  if (!v || p.contact_type === 'aucun') return null;
  if (p.contact_type === 'whatsapp') { const d = v.replace(/\D/g, ''); return d.length >= 9 ? { href: `https://wa.me/${d}`, libelle: '💬 WhatsApp' } : null; }
  if (p.contact_type === 'tel') { const d = v.replace(/[^\d+]/g, ''); return d.replace(/\D/g, '').length >= 9 ? { href: `tel:${d}`, libelle: '📞 Appeler' } : null; }
  if (p.contact_type === 'web') return /^https?:\/\/[^\s<>"]+$/i.test(v) ? { href: v, libelle: '🌐 Visiter' } : null;
  return null;
}
function encartPartenaire(p, emplacement) {
  const l = logoPartenaire(p), c = lienContactPartenaire(p);
  return `<aside class="carte encart-partenaire" data-partenaire="${p.id}" data-emplacement="${emplacement}">
    <div class="ep-tete"><span class="ep-etiquette">Partenaire</span><a class="ep-tous" href="#/partenaires">Tous nos partenaires ›</a></div>
    <div class="ep-corps">
      <div class="ep-logo">${l ? `<img src="${esc(l)}" alt="" loading="lazy">` : esc(p.nom.trim().charAt(0).toUpperCase())}</div>
      <div class="ep-texte"><b>${esc(p.nom)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ''}</div>
    </div>
    ${c ? `<a class="btn petit ep-action" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer" data-clic-partenaire="${p.id}">${c.libelle}</a>` : ''}
  </aside>`;
}
// Vues (une fois par session et par emplacement) et clics
const vuesPartenaires = new Set();
const observateurPartenaires = 'IntersectionObserver' in window ? new IntersectionObserver((entrees) => {
  for (const e of entrees) {
    if (!e.isIntersecting || e.intersectionRatio < 0.5) continue;
    const el = e.target, cle = el.dataset.partenaire + ':' + el.dataset.emplacement;
    observateurPartenaires.unobserve(el);
    if (vuesPartenaires.has(cle)) continue;
    vuesPartenaires.add(cle);
    sb.rpc('compter_partenaire', { p_id: el.dataset.partenaire, p_emplacement: el.dataset.emplacement, p_clic: false }).then(() => {}, () => {});
  }
}, { threshold: [0.5] }) : null;
function suivrePartenaires(zone) {
  if (!zone) return;
  $$('[data-partenaire]', zone).forEach((el) => observateurPartenaires?.observe(el));
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-clic-partenaire]');
  if (!a) return;
  const el = a.closest('[data-partenaire]');
  sb.rpc('compter_partenaire', { p_id: a.dataset.clicPartenaire, p_emplacement: el?.dataset.emplacement || 'page', p_clic: true }).then(() => {}, () => {});
});
let rotationPartenaires = Math.floor(Math.random() * 1000);
async function placerEncartsPartenaires(fil) {
  try {
    if (!fil) return;
    const liste = (await chargerPartenaires()).filter((p) => p.formule === 'or' || p.formule === 'argent');
    if (!liste.length || !fil.isConnected) return;
    const cartes = [...fil.children].filter((x) => x.matches('.carte, article'));
    // Un encart après la 3e publication, puis toutes les 8 publications, en rotation
    const places = [];
    for (let i = 2; i < cartes.length; i += 8) places.push(i);
    if (!places.length) places.push(cartes.length - 1);
    places.forEach((i, k) => {
      const p = liste[(rotationPartenaires + k) % liste.length];
      cartes[Math.max(0, i)]?.insertAdjacentHTML('afterend', encartPartenaire(p, 'fil'));
    });
    rotationPartenaires++;
    suivrePartenaires(fil);
  } catch (_) {}
}
async function mentionBiblePartenaire(zone) {
  try {
    if (!zone) return;
    const ors = (await chargerPartenaires()).filter((p) => p.formule === 'or');
    if (!ors.length || !zone.isConnected) return;
    const p = ors[(rotationPartenaires++) % ors.length], l = logoPartenaire(p), c = lienContactPartenaire(p);
    zone.innerHTML = `<div class="mention-partenaire" data-partenaire="${p.id}" data-emplacement="bible">
      <span class="doux petit">La lecture du jour vous est offerte par</span>
      ${l ? `<img src="${esc(l)}" alt="" loading="lazy">` : ''}<b>${esc(p.nom)}</b>
      ${c ? `<a class="lien-bouton petit" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer" data-clic-partenaire="${p.id}">${c.libelle}</a>` : ''}
    </div>`;
    suivrePartenaires(zone);
  } catch (_) {}
}
async function vuePartenaires() {
  chargement();
  const liste = (await chargerPartenaires(true)).filter((p) => p.formule !== 'evenement')
    .sort((a, b) => FORMULES_PART[a.formule].rang - FORMULES_PART[b.formule].rang || a.nom.localeCompare(b.nom));
  vue.innerHTML = `
    <h1>🤝 Nos partenaires</h1>
    <p class="doux">Ils soutiennent MongongoWay et la diffusion de la louange et de la Parole. Merci à eux !</p>
    <div id="liste-partenaires">${liste.map((p) => encartPartenaire(p, 'page').replace('<a class="ep-tous" href="#/partenaires">Tous nos partenaires ›</a>', `<span class="ep-formule ep-${p.formule}">${FORMULES_PART[p.formule].nom}</span>`)).join('')
      || '<div class="vide"><span class="grand">🤝</span>Aucun partenaire pour le moment.</div>'}</div>
    <div class="carte" style="margin-top:16px"><b>Votre entreprise peut soutenir l'œuvre</b><p class="doux petit" style="margin:6px 0 10px">Devenez partenaire de MongongoWay et faites connaître votre activité auprès des croyants.</p>
      <a class="btn secondaire petit" href="https://wa.me/243825000164?text=${encodeURIComponent('Bonjour, je souhaite devenir partenaire de MongongoWay.')}" target="_blank" rel="noopener noreferrer">💬 Devenir partenaire</a></div>`;
  suivrePartenaires($('#liste-partenaires'));
}

async function vueFil(onglet = 'actualites') {
  if (onglet === 'directs') return vueDirects();
  chargement();
  const uid = etat.session.user.id;
  const type = onglet === 'evenements' ? 'evenement' : 'message';
  const [{ data: pubs, error }, { data: mesJaimes }, { data: nouveautes }, , { data: enCoursDirect }] = await Promise.all([
    (type === 'evenement'
      // Un événement disparaît à minuit, juste après sa date (il reste visible toute la journée de l'événement)
      ? sb.from('publications').select('*, profils!auteur_id(nom_complet, photo_path), categories_billets(id, nom, prix, devise, ordre)').eq('type', type).gte('evt_date', debutDuJour().toISOString())
      : sb.from('publications').select('*, profils!auteur_id(nom_complet, photo_path), evenement:publications!evenement_id(evt_titre, evt_date, evt_lieu, image_path, images)').eq('type', type))
      .or(`statut.eq.publie,auteur_id.eq.${uid}`)
      .order(type === 'evenement' ? 'evt_date' : 'cree_le', { ascending: type === 'evenement' }).limit(200),
    sb.from('publication_jaimes').select('publication_id, reaction').eq('profil_id', uid),
    sb.rpc('nouveautes_fil'),
    chargerMesBillets(),
    sb.from('directs').select('id').eq('statut', 'en_direct').limit(1),
    chargerMesPriorites(),
    chargerMesBlocages()
  ]);
  const directEnCours = !!enCoursDirect?.length;
  if (error) throw error;
  const aimes = new Set((mesJaimes || []).map((x) => x.publication_id));
  (mesJaimes || []).forEach((x) => mesReactions.set(x.publication_id, x.reaction || '❤️'));
  try { lecteurVideos.aimes = aimes; } catch (_) {}   // le lecteur vidéo garde les « j'aime » du fil à jour
  // Nouveautés depuis la dernière visite de cet onglet
  const vuAvant = new Date((type === 'message' ? nouveautes?.vu_actualites : nouveautes?.vu_evenements) || 0);
  const estNouveau = (p) => p.statut === 'publie' && p.auteur_id !== uid && p.publie_le && new Date(p.publie_le) > vuAvant;
  const nbAutreOnglet = Number((type === 'message' ? nouveautes?.evenements : nouveautes?.actualites) || 0);
  const maintenant = Date.now();
  let liste = (pubs || []).filter((p) => !mesBlocages.has(p.auteur_id));
  let html = '';
  if (type === 'message') {
    // Mes publications en attente d'abord, puis les actualités MÉLANGÉES pour varier la lecture :
    // chaque publication glisse au hasard dans une fenêtre de 12 h (les priorités reçoivent 1 h d'avance).
    // Le tirage change à chaque ouverture de l'application mais reste stable pendant la visite.
    let graine = '';
    try { graine = sessionStorage.getItem('mw-graine-fil') || String(Math.random()); sessionStorage.setItem('mw-graine-fil', graine); } catch (_) { graine = String(Math.random()); }
    const hasard = (id) => { let h = 2166136261; for (const c of graine + id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const H = 36e5;
    const cle = (p) => new Date(p.publie_le).getTime() - hasard(p.id) * 12 * H + (mesPriorites.has(p.auteur_id) ? H : 0);
    const publiees = liste.filter((p) => p.statut === 'publie');
    // Pour les membres : les pages Artiste et Dirigeant sont prioritaires pour tous (48 h en tête du fil).
    // Pour une page Artiste ou Dirigeant : ce sont SES priorités (membres non artistes qu'elle a choisis) qui passent en tête 48 h.
    const jeSuisPage = pagesSpeciales.has(etat.session?.user.id);
    const recente = (p) => maintenant - new Date(p.publie_le || p.cree_le).getTime() < 48 * H;
    const enTete = (p) => recente(p) && (jeSuisPage
      ? mesPriorites.has(p.auteur_id) && !pagesSpeciales.has(p.auteur_id)
      : pagesSpeciales.has(p.auteur_id));
    const prioritaires = publiees.filter(enTete).sort((a, b) => new Date(b.publie_le || b.cree_le) - new Date(a.publie_le || a.cree_le));
    liste = [...liste.filter((p) => p.statut !== 'publie'), ...prioritaires, ...publiees.filter((p) => !enTete(p)).sort((a, b) => cle(b) - cle(a))];
    html = liste.map((p) => cartePublication(p, aimes)).join('') || '<div class="vide"><span class="grand">✦</span>Aucune publication pour le moment. Soyez le premier à partager !</div>';
  } else {
    // Classés selon la date de l'événement : le plus proche en haut
    liste = liste.filter((p) => new Date(p.evt_date) >= debutDuJour())
      .sort((a, b) => new Date(a.evt_date) - new Date(b.evt_date));
    html = liste.map((p) => carteEvenement(p, aimes)).join('') || '<div class="vide"><span class="grand">📅</span>Aucun événement à venir pour le moment.</div>';
  }

  vue.innerHTML = `
    ${estAdmin() ? '<div id="alerte-admin"></div><div id="zone-notif-accueil"></div>' : ''}
    <div id="zone-directs"></div>
    ${type === 'message' ? '<div id="zone-anniv"></div>' : ''}
    ${ongletsFil(type === 'message' ? 'actualites' : 'evenements', nbAutreOnglet, directEnCours)}
    ${type === 'message' ? '<div id="zone-bible-accueil"></div><div id="zone-flammes" class="zone-flammes"></div>' : ''}
    ${liste.filter(estNouveau).length ? `<div class="bandeau-nouveautes">✦ <b>${liste.filter(estNouveau).length}</b> ${type === 'message' ? (liste.filter(estNouveau).length > 1 ? 'nouvelles actualités' : 'nouvelle actualité') : (liste.filter(estNouveau).length > 1 ? 'nouveaux événements' : 'nouvel événement')} depuis votre dernière visite</div>` : ''}
    ${type === 'message' ? `
    <form class="carte composeur replie" id="form-pub">
      <div style="display:flex;gap:12px">
        <div class="composeur-moi">${avatar(etat.profil?.nom_complet, etat.profil?.photo_path, undefined, uid)}<span class="composeur-nom">${esc(etat.profil?.nom_complet || '')}</span></div>
        <textarea id="pub-texte" maxlength="3000" placeholder="Partagez quelque chose…" data-long="Partagez une nouvelle, un témoignage, une parole…"></textarea>
      </div>
      <div id="pub-apercu" class="apercu-photos"></div><div id="pub-apercu-video"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:10px">
        <span style="display:flex;gap:14px;flex-wrap:wrap"><label class="lien-photo">📷<span class="mot-lien"> Photos</span><input type="file" id="pub-image" accept="image/*" multiple class="cache"></label>
        <label class="lien-photo">🎬<span class="mot-lien"> Vidéo</span><input type="file" id="pub-video" accept="video/*" class="cache"></label></span>
        <button class="btn petit" type="submit">Publier</button>
      </div>
      ${estAdmin() || estModerateur() ? '' : '<p class="doux petit" style="margin:8px 0 0">Votre publication sera visible par tous après validation par l\'administrateur.</p>'}
    </form>` : `
    <div class="deux-boutons" style="margin:0 0 14px">
      <button class="btn" id="btn-annoncer">＋ Annoncer un événement</button>
      <a class="btn secondaire" href="#/archives">📂 Mes archives<span class="pastille cache" id="nb-archives" style="margin-left:6px"></span></a>
    </div>
    <form class="carte cache" id="form-evt">
      <h3>Nouvel événement</h3>
      <label for="evt-titre">Titre</label><input id="evt-titre" required maxlength="150" placeholder="Ex. Grand concert de louange">
      <div class="deux-col">
        <div><label for="evt-date">Date et heure</label><input id="evt-date" type="datetime-local" required></div>
        <div><label for="evt-lieu">Lieu</label><input id="evt-lieu" maxlength="200" placeholder="Ex. Église Theway, Kinshasa"></div>
      </div>
      ${champsBillet()}
      <label for="evt-texte">Description</label><textarea id="evt-texte" maxlength="3000" placeholder="Programme, artistes, entrée…"></textarea>
      <label>Affiche et photos (facultatif, ${MAX_PHOTOS} max.)</label>
      <label class="lien-photo" style="display:inline-block;margin:0">📷 Choisir des photos<input type="file" id="evt-image" accept="image/*" multiple class="cache"></label>
      <div id="evt-apercu" class="apercu-photos"></div>
      <label class="lien-photo" style="display:inline-block;margin:8px 0 0">🎬 Ajouter une courte vidéo (3 min max.)<input type="file" id="evt-video" accept="video/*" class="cache"></label>
      <div id="evt-apercu-video"></div>
      <button class="btn plein" type="submit">${estAdmin() ? 'Publier l\'événement' : 'Envoyer pour validation'}</button>
    </form>`}
    <div id="fil">${html}</div>`;

  $$('[data-fil]').forEach((b) => b.onclick = () => { location.hash = `#/accueil/${b.dataset.fil}`; });
  // Composeur replié sur une ligne : il s'ouvre dès qu'on écrit ou qu'on choisit une photo / vidéo
  const fp = $('#form-pub');
  if (fp) {
    const ouvrir = () => { fp.classList.remove('replie'); $('#pub-texte').placeholder = $('#pub-texte').dataset.long; };
    $('#pub-texte').addEventListener('focus', ouvrir);
    fp.addEventListener('change', ouvrir);
    $('#pub-texte').addEventListener('blur', () => setTimeout(() => {
      if (!$('#pub-texte').value.trim() && !fp.querySelector('#pub-apercu')?.children.length && !fp.querySelector('#pub-apercu-video')?.children.length && !fp.contains(document.activeElement)) { fp.classList.add('replie'); $('#pub-texte').placeholder = 'Partagez quelque chose…'; }
    }, 250));
  }
  if (type === 'message') { bandeFlammes($('#zone-flammes')); bandeauAnniversaires($('#zone-anniv')); majLigneBibleAccueil(); placerEncartsPartenaires($('#fil')); }
  else compterArchives().then((n) => { const x = $('#nb-archives'); if (x && n) { x.textContent = n; x.classList.remove('cache'); } });
  if (estAdmin()) {
    majAlertesAdmin();
    if (notifPossibles() && Notification.permission === 'default') carteNotifications($('#zone-notif-accueil'));
  }
  bandeauDirects($('#zone-directs'));
  setTimeout(ouvrirCibleFil, 150);  // après la mise en place des clics du fil
  // Étiquette « Nouveau » sur chaque nouvelle publication, puis l'onglet est marqué comme lu
  liste.filter(estNouveau).forEach((p) => {
    const carte = $(`[data-pub="${p.id}"]`);
    if (carte && !carte.querySelector('.etiquette-nouveau')) { carte.classList.add('nouveau'); carte.insertAdjacentHTML('afterbegin', '<span class="etiquette-nouveau">Nouveau</span>'); }
  });
  sb.rpc('marquer_fil_vu', { p_onglet: type === 'message' ? 'actualites' : 'evenements' }).then(() => majBadgeFil());

  // Photos choisies (une ou plusieurs), réduites avant envoi
  const photosPub = selecteurPhotos($('#pub-image'), $('#pub-apercu'));
  const photosEvt = selecteurPhotos($('#evt-image'), $('#evt-apercu'));
  const videoPub = $('#pub-video') ? selecteurVideo($('#pub-video'), $('#pub-apercu-video')) : null;
  const videoEvt = $('#evt-video') ? selecteurVideo($('#evt-video'), $('#evt-apercu-video')) : null;
  const envoyerImages = async (fichiers, bouton) => {
    const chemins = [];
    for (let i = 0; i < fichiers.length; i++) {
      if (fichiers.length > 1) bouton.textContent = `Envoi des photos ${i + 1}/${fichiers.length}…`;
      const f = fichiers[i];
      if (f.size > 5 * 1024 * 1024) throw new Error('Une photo est trop lourde (5 Mo max.).');
      const chemin = `${uid}/${Date.now()}-${i}.${f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg'}`;
      let e;
      try {
        ({ error: e } = await Promise.race([
          sb.storage.from('publications').upload(chemin, f, { contentType: f.type || 'image/jpeg', upsert: true }),
          new Promise((_, ko) => setTimeout(() => ko(new Error('délai dépassé')), 120000))
        ]));
      } catch (x) { e = x; }
      if (e) {
        if (chemins.length) sb.storage.from('publications').remove(chemins);
        const m = e.message || String(e);
        throw new Error(/fetch|délai|network/i.test(m)
          ? `La photo ${i + 1} n'a pas pu être envoyée (connexion trop faible ou coupée). Réessayez.`
          : `Envoi de la photo ${i + 1} impossible : ${m}`);
      }
      chemins.push(chemin);
    }
    return chemins;
  };
  const apresEnvoi = (statut) => toast(statut === 'publie' ? '✓ Publié.' : 'Envoyé ! Visible par tous après validation de l\'administrateur.');
  const erreurPub = (err) => {
    const m = /PUBLICATION_INTERDITE:(.+)$/.exec(err?.message || '');
    if (m) { toast(`⛔ Vous ne pouvez plus publier jusqu'au ${m[1].trim()}, à la suite d'un signalement.`, true); return; }
    erreur(err);
  };

  // Où en est le membre : 5 premières publications vérifiées, surveillance ou interdiction
  if ($('#form-pub') && !estAdmin() && !estModerateur()) {
    sb.rpc('mon_etat_publication').then(({ data: ep }) => {
      if (!ep || !$('#form-pub')) return;
      let t = '';
      if (ep.interdit_jusqua) t = `⛔ Vous ne pouvez plus publier jusqu'au ${new Date(ep.interdit_jusqua).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}, à la suite d'un signalement.`;
      else if (ep.surveillance) t = '👁 Vos publications sont lues par l\'administration avant d\'être visibles.';
      if (t) $('#form-pub').insertAdjacentHTML('afterend', `<p class="etat-pub doux petit">${t}</p>`);
    });
  }
  $('#form-pub')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = $('#pub-texte').value.trim(), fichiers = photosPub.fichiers(), vid = await videoPub?.fichier();
    if (!texte && !fichiers.length && !vid) return toast('Écrivez un message, ajoutez une photo ou une vidéo.', true);
    const b = e.submitter, libelle = b.textContent; b.disabled = true;
    try {
      const video_path = await envoyerVideoPub(vid, b);
      const images = await envoyerImages(fichiers, b);
      const { data: cree, error: e2 } = await sb.from('publications').insert({ auteur_id: uid, type: 'message', texte: texte || null, images, image_path: images[0] || null, video_path }).select('statut').single();
      if (e2) { if (images.length) sb.storage.from('publications').remove(images); if (video_path) sb.storage.from('videos-pub').remove([video_path]); throw e2; }
      apresEnvoi(cree?.statut); vueFil('actualites');
    } catch (err) { erreurPub(err); b.disabled = false; b.textContent = libelle; }
  });
  $('#btn-annoncer')?.addEventListener('click', () => { $('#form-evt').classList.toggle('cache'); });
  brancherChampsBillet();
  $('#form-evt')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = e.submitter, libelle = b.textContent; b.disabled = true;
    try {
      const d = new Date($('#evt-date').value);
      if (isNaN(d)) throw new Error('Choisissez la date et l\'heure.');
      lireChampsBillet();   // vérifie le prix ou les catégories si les billets sont en ligne
      const cats = lireCategories();
      const video_path = await envoyerVideoPub(await videoEvt?.fichier(), b);
      const images = await envoyerImages(photosEvt.fichiers(), b);
      const { data: cree, error: e2 } = await sb.from('publications').insert({
        auteur_id: uid, type: 'evenement', evt_titre: $('#evt-titre').value.trim(), evt_date: d.toISOString(),
        evt_lieu: $('#evt-lieu').value.trim() || null, texte: $('#evt-texte').value.trim() || null, images, image_path: images[0] || null, video_path,
        ...lireChampsBillet()
      }).select('id, statut').single();
      if (e2) { if (images.length) sb.storage.from('publications').remove(images); throw e2; }
      if (cats.length) await enregistrerCategories(cree.id, cats);
      apresEnvoi(cree?.statut); vueFil('evenements');
    } catch (err) { erreurPub(err); b.disabled = false; b.textContent = libelle; }
  });

  // J'aime, commentaires, suppression
  $('#fil').onclick = async (e) => {
    const carte = e.target.closest('[data-pub]');
    if (!carte) return;
    const id = carte.dataset.pub;
    if (e.target.closest('[data-billet]')) { const p = (pubs || []).find((x) => x.id === id); if (p) ouvrirBillet(p); return; }
    const p = liste.find((x) => x.id === id);
    const ph = e.target.closest('[data-photo]');
    if (ph) return visionneuse(photosDe(p), Number(ph.dataset.photo));
    const phe = e.target.closest('[data-photo-evt]');
    if (phe) return visionneuse(photosDe(p.evenement), Number(phe.dataset.photoEvt));
    if (e.target.closest('[data-video-pub]')) return ouvrirLecteurVideos(p, liste);
    if (e.target.closest('[data-jaime]')) {
      if (p.statut !== 'publie') return toast('Disponible après validation.');
      const b = e.target.closest('[data-jaime]'); b.disabled = true;
      const r = aimes.has(id)
        ? await sb.from('publication_jaimes').delete().eq('publication_id', id).eq('profil_id', uid)
        : await sb.from('publication_jaimes').insert({ publication_id: id, profil_id: uid, reaction: reactionAuto(id) });
      b.disabled = false;
      if (r.error) return erreur(r.error);
      if (aimes.has(id)) { aimes.delete(id); mesReactions.delete(id); p.nb_jaime = Math.max(0, p.nb_jaime - 1); } else { aimes.add(id); p.nb_jaime++; }
      majJaime(carte, aimes.has(id), p.nb_jaime);
    }
    if (e.target.closest('[data-qui-aime]')) return quiAime(p);
    if (e.target.closest('[data-com]')) {
      if (p.statut !== 'publie') return toast('Disponible après validation.');
      const zone = $('.zone-com', carte);
      if (!zone.classList.toggle('cache')) await chargerCommentaires(p, zone);
    }
    if (e.target.closest('[data-modif-pub]')) return modifierPublication(p, () => vueFil(type === 'message' ? 'actualites' : 'evenements'));
    if (e.target.closest('[data-suppr-pub]')) {
      ouvrirModale(`<h2 style="margin-top:0">Supprimer cette publication ?</h2><p class="doux">Elle sera retirée du fil pour tout le monde.</p>
        <button class="btn danger plein" id="ok-suppr">Supprimer</button><button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
      $('#ok-suppr').onclick = async () => {
        const { error: e3 } = await sb.from('publications').delete().eq('id', id);
        if (e3) return erreur(e3);
        if (photosDe(p).length) await sb.storage.from('publications').remove(photosDe(p));
        if (p.video_path) sb.storage.from('videos-pub').remove([p.video_path]);
        fermerModale(); toast('Publication supprimée.'); carte.remove();
      };
    }
  };
}

function enteteAuteur(p) {
  return `<div class="pub-entete">
    ${avatar(p.profils?.nom_complet, p.profils?.photo_path, undefined, p.auteur_id)}
    <div style="flex:1;min-width:0"><a class="nom-auteur" href="#/membre/${p.auteur_id}">${esc(p.profils?.nom_complet || 'Membre')}</a>${pagesSpeciales.get(p.auteur_id) ? ` <span class="etiquette-page ${pagesSpeciales.get(p.auteur_id)}">${NOM_PAGE[pagesSpeciales.get(p.auteur_id)]}</span>` : ''}${!lectureSeule && mesPriorites.has(p.auteur_id) ? ' <span class="badge-priorite" title="Dans vos priorités">⭐</span>' : ''}<div class="doux petit">${momentPrecis(p.publie_le || p.cree_le)}${p.modifie_le ? ' · modifié' : ''}</div></div>
    ${boutonModifPub(p)}${boutonSupprPub(p)}${p.auteur_id !== etat.session?.user.id && p.statut === 'publie' ? `<button class="lien-bouton bouton-signaler" data-signaler-pub="${p.id}" data-auteur="${p.auteur_id}" title="Signaler" aria-label="Signaler">⚑</button>` : ''}
  </div>
  ${badgeStatutPub(p)}`;
}
const boutonModifPub = (p) => (!lectureSeule && p.auteur_id === etat.session.user.id && modifiable(p.cree_le)
  ? `<button class="lien-bouton petit" data-modif-pub title="Modifiable pendant 10 minutes après la publication">✎ Modifier</button>` : '');
const boutonSupprPub = (p) => (!lectureSeule && (p.auteur_id === etat.session.user.id || estAdmin()) ? `<button class="lien-bouton petit" style="color:var(--doux)" data-suppr-pub title="Supprimer">🗑</button>` : '');
function badgeStatutPub(p) {
  if (p.statut === 'en_attente') return '<div class="badge en_attente" style="margin-top:8px">En attente de validation · visible par vous seul</div>';
  if (p.statut === 'refuse') return `<div class="badge refuse" style="margin-top:8px">Refusée${p.motif_refus ? ' : ' + esc(p.motif_refus) : ''}</div>`;
  return '';
}
function piedReactions(p, aimes) {
  return `<div class="pub-actions">
      <span class="groupe-jaime"><button class="btn secondaire petit" data-jaime title="J'aime · appui long : autres réactions">${iconeJaime(p.id, aimes.has(p.id))}</button><button class="btn secondaire petit" data-qui-aime title="Voir qui a aimé">${p.nb_jaime}</button></span>
      <button class="btn secondaire petit" data-com>💬 ${p.nb_commentaires}</button>
    </div>
    <div class="zone-com cache"></div>`;
}
// Met à jour le cœur et le nombre de « j'aime » d'une carte
function majJaime(carte, aime, nb) {
  const c = carte.querySelector('[data-jaime]'), n = carte.querySelector('[data-qui-aime]');
  if (c) c.innerHTML = iconeJaime(carte.dataset.pub, aime);
  if (n) n.textContent = nb;
}
// Tout le monde peut voir qui a aimé une publication (le plus récent en haut)
async function quiAime(p) {
  if (!p.nb_jaime) return toast('Personne n\'a encore aimé cette publication.');
  $('#modale').classList.toggle('au-dessus', !!$('#lecteur-videos'));   // au-dessus du lecteur vidéo plein écran
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.from('publication_jaimes').select('profil_id, cree_le, reaction, profils!profil_id(nom_complet, photo_path)')
    .eq('publication_id', p.id).order('cree_le', { ascending: false });
  if (error) { fermerModale(); return erreur(error); }
  const l = (data || []).filter((x) => !mesBlocages.has(x.profil_id));
  const parEmoji = {}; l.forEach((x) => { parEmoji[x.reaction || '❤️'] = (parEmoji[x.reaction || '❤️'] || 0) + 1; });
  ouvrirModale(`<h2 style="margin-top:0">Réactions</h2>
    <p class="doux petit">${l.length} personne${l.length > 1 ? 's' : ''}</p>
    <div class="resume-reactions">${REACTIONS.filter((r) => parEmoji[r]).map((r) => `<span>${r} ${parEmoji[r]}</span>`).join('')}</div>
    <div class="liste-qui-aime">${l.map((x) => `<a class="ligne-qui-aime" href="#/membre/${x.profil_id}" data-fermer>
      <span class="avatar-reaction">${avatar(x.profils?.nom_complet, x.profils?.photo_path)}<i>${x.reaction || '❤️'}</i></span>
      <div style="flex:1;min-width:0"><b>${esc(x.profils?.nom_complet || 'Membre')}</b>${x.profil_id === etat.session?.user.id ? ' <span class="doux petit">(vous)</span>' : ''}
        <div class="doux petit">${momentPrecis(x.cree_le)}</div></div></a>`).join('') || '<p class="doux">Personne pour le moment.</p>'}</div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
}
function cartePublication(p, aimes) {
  const anniv = p.anniversaire_de ? `<div class="pub-anniv">🎂 <b>Anniversaire</b> · ${dateCourte(p.anniversaire_jour)}</div>` : '';
  const recit = p.evenement_id ? `<div class="pub-recit">📖 <b>Retour sur l'événement</b> · ${esc(p.evenement?.evt_titre || 'Événement')}${p.evenement?.evt_date ? ` · ${dateCourte(p.evenement.evt_date)}` : ''}${p.evenement?.evt_lieu ? ` · 📍 ${esc(p.evenement.evt_lieu)}` : ''}</div>` : '';
  return `<article class="carte pub ${p.anniversaire_de ? 'carte-anniv' : ''} ${p.evenement_id ? 'carte-recit' : ''}" data-pub="${p.id}">
    ${anniv}${recit}
    ${p.evenement_id ? photosEvenementRecit(p) : ''}
    ${enteteAuteur(p)}
    ${p.texte ? `${blocTexte(p.texte)}${apercuYoutube(p.texte)}` : ''}
    ${blocVideoPub(p)}
    ${p.evenement_id ? galerieComplete(p) : galerie(p)}
    ${piedReactions(p, aimes)}
  </article>`;
}
// =========================================================
// BILLETTERIE DES ÉVÉNEMENTS
// =========================================================
etat.mesBillets = {};
async function chargerMesBillets() {
  if (!etat.session) return {};
  try {
    const { data } = await sb.from('billets').select('publication_id, quantite, code, statut, categorie_nom').eq('profil_id', etat.session.user.id).eq('statut', 'paye');
    const m = {};
    (data || []).forEach((b) => {
      const x = m[b.publication_id] ||= { quantite: 0, codes: [], categories: [], details: [] };
      x.quantite += b.quantite || 1; x.codes.push(b.code); x.details.push(b);
      if (b.categorie_nom && !x.categories.includes(b.categorie_nom)) x.categories.push(b.categorie_nom);
    });
    etat.mesBillets = m;
  } catch (_) {}
  return etat.mesBillets;
}
function champsBillet(p = {}) {
  const cats = (p.categories_billets || []).slice().sort((x, y) => (x.ordre || 0) - (y.ordre || 0));
  const lignes = cats.length ? cats : [{ nom: 'Standard', prix: '' }, { nom: 'VIP', prix: '' }];
  return `
    <label class="case-billet"><input type="checkbox" id="evt-billet" ${p.billetterie ? 'checked' : ''}> <span>🎟 <b>Billets en ligne</b><br><span class="doux petit">Les participants achètent leur billet dans MongongoWay</span></span></label>
    <div id="bloc-prix-billet" class="bloc-config-billet ${p.billetterie ? '' : 'cache'}">
      <div class="choix-depot" style="margin-top:8px">
        <label><input type="radio" name="mode-billet" value="unique" ${p.billet_par_categorie ? '' : 'checked'}><span><b>Prix unique</b><br><span class="doux petit">Toutes catégories confondues</span></span></label>
        <label><input type="radio" name="mode-billet" value="categories" ${p.billet_par_categorie ? 'checked' : ''}><span><b>Par catégorie</b><br><span class="doux petit">VIP, Standard… chacune son prix</span></span></label>
      </div>
      <div id="billet-unique" class="${p.billet_par_categorie ? 'cache' : ''}">
        <label for="evt-prix-billet">Prix du billet (USD)</label>
        <input id="evt-prix-billet" type="number" min="0.5" step="0.5" value="${p.prix_billet ?? ''}" placeholder="Ex. 5">
      </div>
      <div id="billet-categories" class="${p.billet_par_categorie ? '' : 'cache'}">
        <label>Catégories et prix (USD)</label>
        <div id="liste-categories">${lignes.map(ligneCategorie).join('')}</div>
        <button type="button" class="btn secondaire petit" id="ajout-categorie" style="margin-top:8px">＋ Ajouter une catégorie</button>
      </div>
    </div>`;
}
function ligneCategorie(c = {}) {
  return `<div class="ligne-categorie">
    <input class="cat-nom" maxlength="60" placeholder="Ex. VIP" value="${esc(c.nom || '')}">
    <input class="cat-prix" type="number" min="0.5" step="0.5" placeholder="Prix" value="${c.prix ?? ''}">
    <button type="button" class="lien-bouton cat-suppr" title="Enlever">✕</button>
  </div>`;
}
function brancherChampsBillet() {
  const c = $('#evt-billet');
  if (!c) return;
  c.onchange = () => $('#bloc-prix-billet').classList.toggle('cache', !c.checked);
  $$('input[name=mode-billet]').forEach((r) => r.onchange = () => {
    const cat = $('input[name=mode-billet]:checked').value === 'categories';
    $('#billet-unique').classList.toggle('cache', cat);
    $('#billet-categories').classList.toggle('cache', !cat);
  });
  $('#ajout-categorie').onclick = () => { $('#liste-categories').insertAdjacentHTML('beforeend', ligneCategorie()); $('#liste-categories .ligne-categorie:last-child .cat-nom').focus(); };
  $('#liste-categories').onclick = (e) => { if (e.target.closest('.cat-suppr')) e.target.closest('.ligne-categorie').remove(); };
}
// Champs de la publication (le prix unique) — vérifie aussi les catégories
function lireChampsBillet() {
  const oui = !!$('#evt-billet')?.checked;
  if (!oui) return { billetterie: false, billet_par_categorie: false, prix_billet: null };
  if ($('input[name=mode-billet]:checked')?.value === 'categories') {
    lireCategories();
    return { billetterie: true, billet_par_categorie: true, prix_billet: null, devise_billet: 'USD' };
  }
  const prix = Number($('#evt-prix-billet').value);
  if (!(prix > 0)) throw new Error('Indiquez le prix du billet.');
  return { billetterie: true, billet_par_categorie: false, prix_billet: prix, devise_billet: 'USD' };
}
function lireCategories() {
  if (!$('#evt-billet')?.checked || $('input[name=mode-billet]:checked')?.value !== 'categories') return [];
  const cats = $$('#liste-categories .ligne-categorie').map((l, i) => ({ nom: $('.cat-nom', l).value.trim(), prix: Number($('.cat-prix', l).value), ordre: i }))
    .filter((c) => c.nom || c.prix);
  if (!cats.length) throw new Error('Ajoutez au moins une catégorie de billet.');
  const mauvaise = cats.find((c) => !c.nom || !(c.prix > 0));
  if (mauvaise) throw new Error(`Catégorie « ${mauvaise.nom || 'sans nom'} » : indiquez son nom et son prix.`);
  const noms = cats.map((c) => c.nom.toLowerCase());
  if (new Set(noms).size !== noms.length) throw new Error('Deux catégories ont le même nom.');
  return cats.map((c) => ({ ...c, devise: 'USD' }));
}
// Enregistre les catégories d'un événement (remplace les anciennes)
async function enregistrerCategories(publicationId, cats) {
  const { error: e1 } = await sb.from('categories_billets').delete().eq('publication_id', publicationId);
  if (e1) throw e1;
  if (!cats.length) return;
  const { error: e2 } = await sb.from('categories_billets').insert(cats.map((c) => ({ ...c, publication_id: publicationId })));
  if (e2) throw e2;
}
const categoriesDe = (p) => (p.billet_par_categorie ? (p.categories_billets || []).slice().sort((x, y) => (x.ordre || 0) - (y.ordre || 0)) : []);
function prixAffiche(p) {
  const cats = categoriesDe(p);
  if (!cats.length) return montant(p.prix_billet, p.devise_billet);
  const min = Math.min(...cats.map((c) => Number(c.prix)));
  return cats.length > 1 ? `à partir de ${montant(min, cats[0].devise)}` : montant(min, cats[0].devise);
}
function blocBillet(p) {
  const b = etat.mesBillets[p.id];
  const cats = categoriesDe(p);
  if (b) return `<div class="bloc-billet a-billet"><span>🎟 <b>Vous avez votre billet</b>${b.quantite > 1 ? ` (${b.quantite})` : ''}${b.categories.length ? ' · ' + esc(b.categories.join(', ')) : ''}</span><button class="btn secondaire petit" data-billet>Voir mon billet</button></div>`;
  return `<div class="bloc-billet"><div>🎟 Billet : <b>${prixAffiche(p)}</b>${cats.length > 1 ? `<div class="puces-categories">${cats.map((c) => `<span>${esc(c.nom)} · ${montant(c.prix, c.devise)}</span>`).join('')}</div>` : ''}</div><button class="btn petit" data-billet>Acheter mon billet</button></div>`;
}
async function ouvrirBillet(p) {
  const b = etat.mesBillets[p.id];
  if (b) {
    return ouvrirModale(`
      <div class="ticket">
        <div class="doux petit">MongongoWay · Billet</div>
        <h2 style="margin:6px 0 2px">${esc(p.evt_titre)}</h2>
        <div class="doux petit">📅 ${dateEvenement(p.evt_date)}${p.evt_lieu ? '<br>📍 ' + esc(p.evt_lieu) : ''}</div>
        <div class="ticket-codes">${b.details.map((d) => `<div><span>${esc(d.code)}</span>${d.categorie_nom ? `<small>${esc(d.categorie_nom)}${d.quantite > 1 ? ' × ' + d.quantite : ''}</small>` : ''}</div>`).join('')}</div>
        <p class="doux petit" style="margin:0">Présentez ce code à l'entrée.${b.quantite > 1 ? ` ${b.quantite} places.` : ''}</p>
      </div>
      <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  }
  // Une demande déjà envoyée pour cet événement : on l'indique au lieu d'en refaire une
  const { data: enCours } = await sb.from('paiements').select('id, montant, devise, quantite, cree_le').eq('profil_id', etat.session.user.id)
    .eq('publication_id', p.id).eq('statut', 'en_attente').limit(1);
  if (enCours?.length) {
    const x = enCours[0];
    return ouvrirModale(`
      <h2 style="margin-top:0">🎟 Demande en cours</h2>
      <p class="doux">${esc(p.evt_titre)}</p>
      <div class="carte"><b>${x.quantite || 1} place${(x.quantite || 1) > 1 ? 's' : ''} · ${montant(x.montant, x.devise)}</b><div class="doux petit">Demandé ${momentPrecis(x.cree_le)} · en attente de l'appel de l'administrateur</div></div>
      <p class="doux petit">Dès que l'administrateur a reçu votre paiement Mobile Money, votre billet apparaît ici avec son code.</p>
      <a class="btn plein" href="#/paiements" data-fermer>Voir mes paiements</a>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
  }
  ouvrirModale(`
    <h2 style="margin-top:0">🎟 Acheter mon billet</h2>
    <p class="doux">${esc(p.evt_titre)}<br><span class="petit">📅 ${dateEvenement(p.evt_date)}${p.evt_lieu ? ' · 📍 ' + esc(p.evt_lieu) : ''}</span></p>
    ${categoriesDe(p).length ? `<label>Catégorie</label>
    <div class="choix-categories">${categoriesDe(p).map((c, i) => `<label><input type="radio" name="cat-billet" value="${c.id}" data-prix="${c.prix}" ${i === 0 ? 'checked' : ''}><span><b>${esc(c.nom)}</b><span>${montant(c.prix, c.devise)}</span></span></label>`).join('')}</div>` : ''}
    <label for="nb-billets">Nombre de places</label>
    <input id="nb-billets" type="number" min="1" max="20" value="1">
    <label>Payer avec</label>
    <div class="operateurs">
      <label><input type="radio" name="op" value="mpesa" checked><span>M-Pesa</span></label>
      <label><input type="radio" name="op" value="orange_money"><span>Orange Money</span></label>
      <label><input type="radio" name="op" value="airtel_money"><span>Airtel Money</span></label>
    </div>
    <label for="tel-paie">Numéro Mobile Money</label>
    <input id="tel-paie" type="tel" inputmode="tel" value="${esc((etat.profil?.telephone || '').replace('+243', '0'))}">
    ${NOTE_PAIEMENT}
    <button class="btn plein" id="payer-billet">Payer</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  const total = () => {
    const n = Math.max(1, Math.min(20, Number($('#nb-billets').value) || 1));
    const cat = $('input[name=cat-billet]:checked');
    const prix = cat ? Number(cat.dataset.prix) : Number(p.prix_billet);
    $('#payer-billet').textContent = `Demander à payer ${montant(n * prix, p.devise_billet)}${cat ? ' · ' + cat.closest('label').querySelector('b').textContent : ''}`;
  };
  $('#nb-billets').oninput = total;
  $$('input[name=cat-billet]').forEach((x) => x.onchange = total);
  total();
  $('#payer-billet').onclick = () => demanderPaiement({ p_type: 'billet', p_publication: p.id, p_categorie: $('input[name=cat-billet]:checked')?.value || null,
    p_quantite: Math.max(1, Math.min(20, Number($('#nb-billets').value) || 1)) }, $('#payer-billet'));
}

function carteEvenement(p, aimes, passe = false) {
  const d = new Date(p.evt_date);
  return `<article class="carte pub evenement ${passe ? 'passe' : ''}" data-pub="${p.id}">
    ${blocVideoPub(p)}${galerie(p)}
    <div style="display:flex;gap:14px;align-items:flex-start;margin-top:${photosDe(p).length ? '12px' : '0'}">
      <div class="date-evt"><b>${d.getDate()}</b><span>${d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span></div>
      <div style="flex:1;min-width:0">
        <h3 style="margin:0">${esc(p.evt_titre)}</h3>
        ${!passe ? `<span class="rebours">⏳ ${compteARebours(p.evt_date)}</span>` : ''}
        <div class="doux petit" style="margin-top:4px">Publié ${momentPrecis(p.publie_le || p.cree_le)}</div>
        <div class="doux petit" style="margin-top:4px">📅 ${dateEvenement(p.evt_date)}${p.evt_lieu ? `<br>📍 ${esc(p.evt_lieu)}` : ''}</div>
      </div>
    </div>
    ${p.billetterie && !passe ? blocBillet(p) : ''}
    ${p.texte ? `${blocTexte(p.texte)}${apercuYoutube(p.texte)}` : ''}
    <div class="doux petit" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center"><span>Annoncé par <a href="#/membre/${p.auteur_id}">${esc(p.profils?.nom_complet || 'un membre')}</a>${p.modifie_le ? ' · modifié' : ''}</span><span>${boutonModifPub(p)}${boutonSupprPub(p)}${p.auteur_id !== etat.session?.user.id && p.statut === 'publie' ? `<button class="lien-bouton bouton-signaler" data-signaler-pub="${p.id}" data-auteur="${p.auteur_id}" title="Signaler" aria-label="Signaler">⚑</button>` : ''}</span></div>
    ${badgeStatutPub(p)}
    ${piedReactions(p, aimes)}
  </article>`;
}

// =========================================================
// APPARENCE : MODE NUIT (par défaut) / MODE JOUR
// =========================================================
function themeActuel() { return document.documentElement.dataset.theme === 'jour' ? 'jour' : 'nuit'; }
function appliquerTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('mw-theme', t); } catch (_) {}
  $('meta[name=theme-color]')?.setAttribute('content', t === 'jour' ? '#f6f2ea' : '#141022');
  const b = $('#btn-theme');
  if (b) { b.textContent = t === 'jour' ? '☾' : '☀'; b.title = t === 'jour' ? 'Passer en mode nuit' : 'Passer en mode jour'; }
}
function basculerTheme() { appliquerTheme(themeActuel() === 'jour' ? 'nuit' : 'jour'); }
appliquerTheme(themeActuel());
$('#btn-theme')?.addEventListener('click', basculerTheme);

// =========================================================
// PHOTOS MULTIPLES DES PUBLICATIONS
// =========================================================
const MAX_PHOTOS = 10;
const photosDe = (p) => (p?.images?.length ? p.images : p?.image_path ? [p.image_path] : []);

// Réduit une photo (1600 px max., JPEG) pour un envoi rapide ; garde l'original en cas d'échec
async function reduireImage(f) {
  // Copie immédiate en mémoire : sur Android, le fichier choisi peut devenir illisible quelques instants plus tard
  // (l'envoi partait alors dans le vide, sans message).
  try { f = new File([await f.arrayBuffer()], f.name || 'photo.jpg', { type: f.type || 'image/jpeg' }); } catch (_) { /* on garde l'original */ }
  try {
    if (!/^image\/(jpeg|png|webp|heic|heif)/.test(f.type) && !/\.(jpe?g|png|webp|heic)$/i.test(f.name)) return f;
    const bmp = await createImageBitmap(f);
    const max = 1600, r = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (r === 1 && f.size < 1.5 * 1024 * 1024 && f.type !== 'image/heic') { bmp.close?.(); return f; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    return blob && blob.size < f.size ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : f;
  } catch (_) { return f; }
}

// Prépare une photo dès qu'elle est choisie : copie en mémoire, réduite et convertie en JPEG
async function preparerPhoto(f) {
  const brut = new Blob([await f.arrayBuffer()], { type: f.type || 'image/jpeg' }); // lecture immédiate (sinon erreur)
  let img;
  try { img = await createImageBitmap(brut); } catch (_) {
    img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Format de photo non pris en charge')); i.src = URL.createObjectURL(brut); });
  }
  const l = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
  const r = Math.min(1, 1600 / Math.max(l, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l * r)); c.height = Math.max(1, Math.round(h * r));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  const jpeg = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  if (jpeg && jpeg.size > 0) return new File([jpeg], 'photo.jpg', { type: 'image/jpeg' });
  if (/^image\/(jpeg|png|webp)$/.test(brut.type)) return new File([brut], 'photo', { type: brut.type });
  throw new Error('Photo illisible');
}

// Sélecteur : on peut choisir plusieurs photos, en ajouter encore, et en retirer une
function selecteurPhotos(input, zone) {
  let liste = [];
  if (!input || !zone) return { fichiers: () => [] };
  const dessiner = () => {
    zone.innerHTML = liste.map((x, i) => `<div class="vignette"><img src="${x.url}" alt=""><button type="button" data-retirer="${i}" title="Retirer">×</button></div>`).join('')
      + (liste.length ? `<div class="doux petit nb-photos">${liste.length}/${MAX_PHOTOS} photo${liste.length > 1 ? 's' : ''}</div>` : '');
  };
  input.addEventListener('change', async () => {
    // On lit les photos TOUT DE SUITE : sur certains Android, le fichier choisi n'est plus lisible au moment de l'envoi
    const choisis = [...input.files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name) || !f.type);
    const place = MAX_PHOTOS - liste.length;
    if (choisis.length > place) toast(`${MAX_PHOTOS} photos maximum par publication.`, true);
    const aLire = choisis.slice(0, Math.max(0, place));
    if (!aLire.length) { input.value = ''; return; }
    zone.insertAdjacentHTML('beforeend', '<div class="doux petit nb-photos" data-lecture>Préparation des photos…</div>');
    let illisibles = 0;
    for (const f of aLire) {
      try { const pret = await preparerPhoto(f); liste.push({ f: pret, url: URL.createObjectURL(pret) }); }
      catch (e) { console.error(e); illisibles++; }
    }
    input.value = '';
    dessiner();
    if (illisibles) toast(illisibles > 1 ? `${illisibles} photos n'ont pas pu être lues. Choisissez-les depuis « Fichiers » ou « Galerie ».` : 'Cette photo n\'a pas pu être lue. Choisissez-la depuis « Fichiers » ou « Galerie ».', true);
  });
  zone.addEventListener('click', (e) => {
    const b = e.target.closest('[data-retirer]');
    if (!b) return;
    URL.revokeObjectURL(liste[+b.dataset.retirer].url);
    liste.splice(+b.dataset.retirer, 1);
    dessiner();
  });
  return { fichiers: () => liste.map((x) => x.f) };
}

// Affichage en mosaïque (1, 2, 3, 4 et plus)
// Retour sur un événement : les photos publiées avec l'événement, en haut
function photosEvenementRecit(p) {
  const ph = photosDe(p.evenement); if (!ph.length) return '';
  if (ph.length === 1) return `<img class="pub-image recit-affiche" data-photo-evt="0" src="${esc(urlImagePub(ph[0]))}" alt="" loading="lazy">`;
  return `<div class="galerie-complete recit-affiches">${ph.map((x, i) => `<div class="g-case" data-photo-evt="${i}"><img src="${esc(urlImagePub(x))}" alt="" loading="lazy"></div>`).join('')}</div>`;
}
// Retour sur un événement : toutes les photos visibles (pas de « +6 »)
function galerieComplete(p) {
  const ph = photosDe(p); if (!ph.length) return '';
  if (ph.length === 1) return galerie(p);
  return `<div class="galerie-complete">${ph.map((x, i) => `<div class="g-case" data-photo="${i}"><img src="${esc(urlImagePub(x))}" alt="" loading="lazy"></div>`).join('')}</div>`;
}
function galerie(p) {
  const ph = photosDe(p);
  if (!ph.length) return '';
  const vis = ph.slice(0, 4), reste = ph.length - vis.length;
  if (ph.length === 1) return `<img class="pub-image" data-photo="0" src="${esc(urlImagePub(ph[0]))}" alt="" loading="lazy">`;
  return `<div class="galerie g${vis.length}">${vis.map((x, i) => `<div class="g-case" data-photo="${i}"><img src="${esc(urlImagePub(x))}" alt="" loading="lazy">${i === 3 && reste > 0 ? `<span class="g-plus">+${reste}</span>` : ''}</div>`).join('')}</div>`;
}

// ⬇ Enregistrer une image ou une vidéo de MongongoWay dans le téléphone (dossier Téléchargements, visible dans la Galerie)
async function enregistrerMedia(url, genre, bouton) {
  const texte = bouton?.textContent;
  if (bouton) { bouton.disabled = true; bouton.textContent = '⏳ Enregistrement…'; }
  try {
    const r = await fetch(url); if (!r.ok) throw new Error('Fichier introuvable.');
    const b = await r.blob();
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' })[b.type]
      || (url.split('?')[0].match(/\.([a-z0-9]{3,4})$/i)?.[1] || (genre === 'video' ? 'mp4' : 'jpg')).toLowerCase();
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const nom = `MongongoWay-${genre === 'video' ? 'video' : 'image'}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${ext}`;
    const u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    toast(genre === 'video' ? '✓ Vidéo enregistrée dans le téléphone (Téléchargements).' : '✓ Image enregistrée dans le téléphone (Téléchargements).');
  } catch (e) { erreur(e); }
  if (bouton) { bouton.disabled = false; bouton.textContent = texte; }
}

// Visionneuse plein écran : précédente / suivante, glisser du doigt
function visionneuse(photos, i = 0) {
  if (!photos.length) return;
  const fond = document.createElement('div');
  fond.className = 'visionneuse';
  document.body.appendChild(fond);
  const montrer = () => {
    fond.innerHTML = `<img src="${esc(/^https?:/.test(photos[i]) ? photos[i] : urlImagePub(photos[i]))}" alt="">
      <button class="v-fermer" title="Fermer">×</button>
      <button class="v-enreg" title="Enregistrer l'image dans le téléphone">⬇ Enregistrer</button>
      ${photos.length > 1 ? `<button class="v-prec" title="Précédente">‹</button><button class="v-suiv" title="Suivante">›</button><div class="v-compte">${i + 1} / ${photos.length}</div>` : ''}`;
  };
  const aller = (d) => { i = (i + d + photos.length) % photos.length; montrer(); };
  const fermer = () => { fond.remove(); document.removeEventListener('keydown', clavier); };
  const clavier = (e) => { if (e.key === 'Escape') fermer(); if (e.key === 'ArrowLeft') aller(-1); if (e.key === 'ArrowRight') aller(1); };
  document.addEventListener('keydown', clavier);
  fond.addEventListener('click', (e) => {
    if (e.target.closest('.v-prec')) return aller(-1);
    if (e.target.closest('.v-suiv')) return aller(1);
    const en = e.target.closest('.v-enreg');
    if (en) return enregistrerMedia(fond.querySelector('img').src, 'image', en);
    if (e.target.closest('.v-fermer') || e.target === fond) fermer();
  });
  let x0 = null;
  fond.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  fond.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50 && photos.length > 1) aller(dx < 0 ? 1 : -1); x0 = null; });
  montrer();
}

// =========================================================
// MESSAGES PRIVÉS
// =========================================================
let minuterieConversation = null;
async function majBadgeMessages() {
  const pastille = $('#badge-msg');
  if (!pastille) return;
  if (!etat.session) { pastille.classList.add('cache'); return; }
  const { data } = await sb.rpc('nb_messages_non_lus');
  const n = Number(data || 0);
  pastille.textContent = n > 99 ? '99+' : String(n);
  pastille.classList.toggle('cache', !n);
}
setInterval(() => { if (document.visibilityState === 'visible') { majBadgeMessages(); majBadgeFil(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') majBadgeFil(); });

// Pastille du Fil : nouvelles actualités + nouveaux événements depuis la dernière visite
async function majBadgeFil() {
  const pastille = $('#pastille-fil');
  if (!pastille) return;
  if (!etat.session) { pastille.classList.add('cache'); return; }
  const { data } = await sb.rpc('nouveautes_fil');
  const n = Number(data?.actualites || 0) + Number(data?.evenements || 0);
  pastille.textContent = n > 99 ? '99+' : String(n);
  pastille.classList.toggle('cache', !n);
  pastille.title = `${data?.actualites || 0} actualité(s), ${data?.evenements || 0} événement(s)`;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') majBadgeMessages(); });

function momentMessage(d) {
  const j = new Date(d), maintenant = new Date();
  if (j.toDateString() === maintenant.toDateString()) return j.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return j.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

async function vueMessages(autre) {
  if (autre) return vueConversation(autre);
  chargement();
  const { data: convs, error } = await sb.rpc('mes_conversations');
  if (error) throw error;
  vue.innerHTML = `
    <h1>Messages</h1>
    <div class="recherche"><input id="cherche-dest" type="search" placeholder="Écrire à… (rechercher un membre par son nom)"></div>
    <div id="resultats-dest" class="liste cache" style="margin-bottom:14px"></div>
    <div id="liste-convs" class="liste liste-simple">${(convs || []).map((c) => `
      <a class="ligne-titre conv ${c.non_lus ? 'non-lu' : ''}" href="#/messages/${c.autre_id}">
        ${avatar(c.nom_complet, c.photo_path)}
        <div class="lt-infos">
          <div class="lt-titre">${esc(c.nom_complet || 'Membre')} <span class="presence-mini" data-presence="${c.autre_id}"></span></div>
          <div class="lt-artiste">${c.dernier_de_moi ? 'Vous : ' : ''}${esc(c.dernier_contenu)}</div>
        </div>
        <div class="conv-droite"><span class="doux petit">${momentMessage(c.dernier_le)}</span>${c.non_lus ? `<span class="pastille">${c.non_lus}</span>` : ''}</div>
      </a>`).join('') || '<div class="vide"><span class="grand">✉</span>Aucun message pour le moment.<br>Recherchez un membre ci-dessus, ou touchez le nom d\'une personne dans le Fil pour lui écrire.</div>'}</div>`;
  majPresences(vue);

  let t = null;
  $('#cherche-dest').oninput = (e) => {
    clearTimeout(t);
    const q = e.target.value.trim(), zone = $('#resultats-dest');
    if (q.length < 2) { zone.classList.add('cache'); return; }
    t = setTimeout(async () => {
      const { data, error: e2 } = await sb.from('profils').select('id, nom_complet, photo_path').ilike('nom_complet', `%${q.replace(/[%_,()]/g, ' ')}%`)
        .neq('id', etat.session.user.id).order('nom_complet').limit(20);
      if (e2) return erreur(e2);
      zone.classList.remove('cache');
      zone.innerHTML = (data || []).map((m) => `
        <a class="ligne-titre" href="#/messages/${m.id}">${avatar(m.nom_complet, m.photo_path)}
        <div class="lt-infos"><div class="lt-titre">${esc(m.nom_complet || 'Membre')}</div></div><span class="btn petit">✉ Écrire</span></a>`).join('')
        || '<div class="vide" style="padding:14px">Aucun membre trouvé.</div>';
    }, 300);
  };
}

// Origine d'un message : « message simple » quand il n'y en a pas
const CONTEXTES_MSG = {
  annonce: ['💼', 'Au sujet de l\'annonce', (id) => `#/annonce/${id}`],
  candidature: ['📨', 'Au sujet de votre candidature', (id) => `#/annonce/${id}`],
  artiste: ['🎵', 'Depuis la page de l\'artiste', (id) => `#/a/${id}`],
  carnet: ['📒', 'Depuis le Carnet de références', () => '#/affaires/carnet'],
  anniversaire: ['🎂', 'Pour son anniversaire', null],
  dossier: ['📄', 'Depuis le dossier professionnel', null],
  flamme: ['🔥', 'En réponse à sa flamme', null],
  page: ['📩', 'Message reçu sur votre page', null],
  reponse_page: ['💬', 'Réponse à votre message', null],
  communion: ['🏠', 'Au sujet de la communion', (id) => `#/communions/${id}`]
};
async function lireContexteMessage() {
  const [, , type, id] = location.hash.replace(/^#\//, '').split('/');
  if (!CONTEXTES_MSG[type]) return null;
  const vraiId = /^[0-9a-f-]{36}$/i.test(id || '') ? id : null;
  let libelle = '';
  try {
    if ((type === 'annonce' || type === 'candidature') && vraiId) libelle = (await sb.from('annonces').select('titre').eq('id', vraiId).maybeSingle()).data?.titre || '';
    else if (type === 'artiste' && vraiId) libelle = (await sb.from('artistes').select('nom_scene').eq('id', vraiId).maybeSingle()).data?.nom_scene || '';
    else if (type === 'carnet' && vraiId) libelle = (await sb.from('activites_pro').select('activite').eq('id', vraiId).maybeSingle()).data?.activite || '';
    else if (type === 'communion' && vraiId) libelle = (await sb.from('communions').select('nom').eq('id', vraiId).maybeSingle()).data?.nom || '';
  } catch (_) {}
  return { contexte_type: type, contexte_id: vraiId, contexte_libelle: libelle.slice(0, 160) || null };
}
function lienContexte(m) {
  const c = CONTEXTES_MSG[m.contexte_type]; if (!c) return '';
  const texte = `<span class="ctx-ico">${c[0]}</span><span><b>${c[1]}</b>${m.contexte_libelle ? ' · ' + esc(m.contexte_libelle) : ''}</span>`;
  return c[2] && m.contexte_id ? `<a class="contexte-msg" href="${c[2](m.contexte_id)}">${texte}</a>` : `<div class="contexte-msg">${texte}</div>`;
}

async function vueConversation(autre) {
  const uid = etat.session.user.id;
  chargerMesBlocages();
  if (autre === uid) { location.hash = '#/messages'; return; }
  chargement();
  const { data: p, error } = await sb.from('profils').select('id, nom_complet, photo_path').eq('id', autre).maybeSingle();
  if (error) throw error;
  if (!p) { vue.innerHTML = '<div class="vide">Membre introuvable.</div>'; return; }
  const versPage = !contactDirectPermis(autre);   // un membre face à une page : pas d'appel, pas de message direct
  const jeSuisPage = !!pagesSpeciales.get(uid);
  vue.innerHTML = `
    <div class="conv-entete">
      <a href="#/messages" class="lien-bouton" style="font-size:22px" title="Retour">‹</a>
      <a href="#/membre/${p.id}" class="conv-qui">${avatar(p.nom_complet, p.photo_path)}<span class="conv-nom"><b>${esc(p.nom_complet || 'Membre')}</b><small data-presence="${p.id}"></small></span></a>
      ${versPage ? '' : `<button class="lien-bouton conv-appel" id="btn-appel-audio" title="Appel audio" aria-label="Appel audio">📞</button>
      <button class="lien-bouton conv-appel" id="btn-appel-video" title="Appel vidéo" aria-label="Appel vidéo">🎥</button>`}
      <button class="lien-bouton conv-suppr" id="btn-suppr-conv" title="Supprimer la conversation" aria-label="Supprimer la conversation">🗑</button>
    </div>
    <div id="bandeau-blocage" class="bandeau-priorite cache"></div>
    <div id="fil-messages" class="fil-messages"><div class="doux petit" style="text-align:center">Chargement…</div></div>
    <div id="barre-contexte" class="barre-reponse barre-contexte cache"><div class="citation" id="texte-contexte"></div><button type="button" class="lien-bouton" id="annuler-contexte" title="Écrire un message simple">✕</button></div>
    <div id="barre-reponse" class="barre-reponse cache"><div class="citation" id="citation-reponse"></div><button type="button" class="lien-bouton" id="annuler-reponse" title="Annuler la réponse">✕</button></div>
    <div id="zone-enreg" class="zone-enreg cache">
      <span class="point-enreg"></span><b id="chrono-enreg">0:00</b><span class="doux petit" style="flex:1">Enregistrement…</span>
      <button type="button" class="btn secondaire petit" id="btn-annuler-enreg" title="Annuler">✕</button>
      <button type="button" class="btn petit" id="btn-envoyer-enreg">➤ Envoyer</button>
    </div>
    <form id="form-msg" class="form-msg">
      <button type="button" class="btn secondaire bouton-rond" id="btn-joindre-audio" title="Joindre un fichier audio">📎</button>
      <input type="file" id="fichier-audio-msg" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus" class="cache">
      <textarea id="msg-texte" maxlength="2000" rows="1" placeholder="Écrire un message…"></textarea>
      <button type="button" class="btn secondaire bouton-rond" id="btn-micro" title="Enregistrer un message vocal">🎤</button>
      <button class="btn bouton-rond" type="submit" title="Envoyer">➤</button>
    </form>
    <div class="progression cache" id="prog-msg"><div></div></div>
    ${versPage ? `<div class="carte page-pas-direct"><p style="margin:0 0 8px">${badgePage(pagesSpeciales.get(autre))} <b>${esc(p.nom_complet || 'Cette page')}</b> est une page ${NOM_PAGE[pagesSpeciales.get(autre)]} : pas de message direct ni d'appel. Laissez-lui un message sur sa page ; sa réponse arrivera ici.</p><button class="btn plein" id="ecrire-page">✉️ Laisser un message à ${esc(p.nom_complet || 'la page')}</button></div>` : ''}
    <p class="doux petit" style="text-align:center;margin-top:6px">🔒 Conversation privée : visible seulement par vous deux.</p>`;
  majPresences(vue);
  if (versPage) {
    $('#form-msg').classList.add('cache');
    $('#ecrire-page').onclick = () => laisserMessagePage(autre, p.nom_complet, () => vueConversation(autre));
  }

  let messages = [];
  const liensAudio = {};   // chemin → lien temporaire d'écoute
  const { data: eff } = await sb.from('conversations_effacees').select('efface_le').eq('profil_id', uid).eq('autre_id', autre).maybeSingle();
  const effaceLe = eff?.efface_le || null;
  const resume = (m) => {
    if (!m) return '<i>Message plus ancien</i>';
    const qui = m.expediteur_id === uid ? 'Vous' : esc(p.nom_complet || 'Membre');
    const quoi = m.audio_path ? `🎤 Message vocal${m.audio_duree ? ' · ' + duree(m.audio_duree) : ''}${m.contenu?.trim() ? ' · ' + esc(m.contenu.trim().slice(0, 60)) : ''}`
      : esc(m.contenu.trim().slice(0, 120)) + (m.contenu.trim().length > 120 ? '…' : '');
    return `<b>${qui}</b><span>${quoi}</span>`;
  };
  const ligneAppel = (x) => {
    const sortant = x.appelant_id === uid;
    const nomType = x.type === 'video' ? 'Appel vidéo' : 'Appel audio';
    const issue = x.statut === 'termine' ? (x.duree_sec ? duree(x.duree_sec) : 'terminé')
      : x.statut === 'refuse' ? (sortant ? 'refusé' : 'refusé') : x.statut === 'annule' ? (sortant ? 'annulé' : 'manqué') : (sortant ? 'sans réponse' : 'manqué');
    const manque = !sortant && x.statut !== 'termine';
    return `<div class="ligne-appel ${manque ? 'manque' : ''}" data-rappel="${x.type}">${x.type === 'video' ? '🎥' : '📞'} ${sortant ? '↗' : '↙'} ${nomType} · ${issue} · ${momentPrecis(x.cree_le)}${manque ? ' · <u>Rappeler</u>' : ''}</div>`;
  };
  const bulle = (m) => m.estAppel ? ligneAppel(m) : `<div class="bulle ${m.expediteur_id === uid ? 'moi' : 'lui'}" data-msg="${m.id}">
      ${m.contexte_type ? lienContexte(m) : ''}
      ${m.reponse_a ? `<div class="citation dans-bulle" data-aller="${m.reponse_a}">${resume(messages.find((x) => x.id === m.reponse_a))}</div>` : ''}
      ${m.audio_path ? `<div class="bulle-audio" data-vocal data-duree="${m.audio_duree || 0}"><button type="button" class="va-jouer" aria-label="Écouter">▶</button><div class="va-milieu"><div class="va-barre"><div class="va-plein"></div><span class="va-point"></span></div><div class="va-infos"><span>🎤 Message vocal</span><span class="va-temps">${m.audio_duree ? duree(m.audio_duree) : '0:00'}</span></div></div><audio preload="none" src="${esc(liensAudio[m.audio_path] || '')}"></audio></div>` : ''}
      ${(() => {   // affichage compact : heure courte glissée à droite, au bout du texte
        const h = `<span class="bulle-heure" title="${esc(momentPrecis(m.cree_le))}">${m.modifie_le ? '<span class="modifie">modifié</span> · ' : ''}${heureBulle(m.cree_le)}${m.expediteur_id === uid ? (m.lu_le ? ' · Lu' : ' · Envoyé') : ''}</span>`;
        return m.contenu?.trim() ? `<div class="bulle-texte">${texteRiche(m.contenu)}${h}</div>` : `<div class="bulle-heure-seule">${h}</div>`;
      })()}
      ${zoneReac('message', m.id)}
    </div>`;
  let signatureReac = '';
  const charger = async (defiler) => {
    let q = sb.from('messages').select('*')
      .or(`and(expediteur_id.eq.${uid},destinataire_id.eq.${autre}),and(expediteur_id.eq.${autre},destinataire_id.eq.${uid})`);
    if (effaceLe) q = q.gt('cree_le', effaceLe);
    const { data: brut, error: e2 } = await q.order('cree_le', { ascending: false }).limit(200);
    if (e2) return erreur(e2);
    // Mes « messages à une page » ne s'affichent pas chez moi : seules les réponses de la page arrivent
    const data = (brut || []).filter((m) => !(m.expediteur_id === uid && m.contexte_type === 'page'));
    let qa = sb.from('appels').select('id, appelant_id, appele_id, type, statut, cree_le, duree_sec')
      .or(`and(appelant_id.eq.${uid},appele_id.eq.${autre}),and(appelant_id.eq.${autre},appele_id.eq.${uid})`);
    if (effaceLe) qa = qa.gt('cree_le', effaceLe);
    const { data: appels } = await qa.order('cree_le', { ascending: false }).limit(50);
    const nouveaux = [...(data || []), ...(appels || []).filter((x) => x.statut !== 'sonne' && x.statut !== 'en_cours').map((x) => ({ ...x, estAppel: true }))]
      .sort((x, y) => new Date(x.cree_le) - new Date(y.cree_le));
    const aSigner = nouveaux.map((m) => m.audio_path).filter((c) => c && !liensAudio[c]);
    if (aSigner.length) {
      const { data: liens } = await sb.storage.from('messages-audio').createSignedUrls(aSigner, 60 * 60 * 6);
      (liens || []).forEach((l, i) => { if (l?.signedUrl) liensAudio[aSigner[i]] = l.signedUrl; });
    }
    await lireReactions('message', nouveaux.filter((m) => !m.estAppel).map((m) => m.id));
    const sigReac = nouveaux.map((m) => (reactionsCache['message:' + m.id] || []).map((r) => r.profil_id + r.emoji).join()).join('|');
    const change = nouveaux.length !== messages.length || nouveaux.some((m, i) => m.id !== messages[i]?.id || m.lu_le !== messages[i]?.lu_le || m.modifie_le !== messages[i]?.modifie_le) || sigReac !== signatureReac;
    signatureReac = sigReac;
    messages = nouveaux;
    const zone = $('#fil-messages');
    if (!zone) return;
    const enEcoute = [...zone.querySelectorAll('audio')].some((a) => !a.paused);
    if ((change || defiler) && !(enEcoute && !defiler)) {
      const enBas = zone.scrollHeight - zone.scrollTop - zone.clientHeight < 80;
      zone.innerHTML = messages.map(bulle).join('') || `<div class="vide" style="padding:20px"><span class="grand">✉</span>Écrivez le premier message à ${esc(p.nom_complet || 'ce membre')}.</div>`;
      if (defiler || enBas) zone.scrollTop = zone.scrollHeight;
    }
    if (messages.some((m) => m.destinataire_id === uid && !m.lu_le)) { await sb.rpc('marquer_messages_lus', { autre }); majBadgeMessages(); }
  };
  await charger(true);
  window.__rafraichirConversation = () => { if ($('#fil-messages')) charger(true); };
  $('#btn-appel-audio')?.addEventListener('click', () => lancerAppel(autre, p.nom_complet, 'audio'));
  $('#btn-appel-video')?.addEventListener('click', () => lancerAppel(autre, p.nom_complet, 'video'));
  clearInterval(minuterieConversation);
  minuterieConversation = setInterval(() => { if (document.visibilityState === 'visible' && $('#fil-messages')) charger(false); }, 8000);

  const ta = $('#msg-texte');
  // zone de saisie compacte : elle grandit jusqu'à 4 lignes, puis défile
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 104) + 'px'; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width: 900px)').matches) { e.preventDefault(); $('#form-msg').requestSubmit(); } });
  // ---------- Origine du message (annonce, candidature, artiste…) ----------
  let contexte = await lireContexteMessage();
  if (!contexte && jeSuisPage) {
    const derniere = [...messages].reverse().find((m) => !m.estAppel && m.expediteur_id === autre);
    if (derniere?.contexte_type === 'page') contexte = { contexte_type: 'reponse_page', contexte_id: null, contexte_libelle: (derniere.contenu || '').trim().slice(0, 160) || '🎤 Message vocal' };
  }
  const afficherContexte = () => {
    $('#barre-contexte').classList.toggle('cache', !contexte);
    $('#texte-contexte').innerHTML = contexte ? `<b>${CONTEXTES_MSG[contexte.contexte_type][0]} ${CONTEXTES_MSG[contexte.contexte_type][1]}</b><span>${esc(contexte.contexte_libelle || '')}</span>` : '';
  };
  const oublierContexte = () => { contexte = null; afficherContexte(); try { history.replaceState(null, '', `#/messages/${autre}`); } catch (_) {} };
  $('#annuler-contexte').onclick = oublierContexte;
  afficherContexte();
  // ---------- Messages audio : enregistrement au micro ou fichier joint ----------
  const prog = $('#prog-msg');
  let reponseA = null;
  const choisirReponse = (m) => {
    reponseA = m ? m.id : null;
    $('#barre-reponse').classList.toggle('cache', !m);
    $('#citation-reponse').innerHTML = m ? resume(m) : '';
    if (m) ta.focus();
  };
  $('#annuler-reponse').onclick = () => choisirReponse(null);
  const envoyerAudio = async (blob, dureeSec) => {
    const type0 = (blob.type || 'audio/webm').split(';')[0];
    const typesOk = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/aac': 'aac', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };
    let fichier = blob, type = type0 === 'audio/mp3' ? 'audio/mpeg' : type0 === 'audio/m4a' ? 'audio/x-m4a' : type0 === 'audio/x-wav' ? 'audio/wav' : type0, ext = typesOk[type0];
    prog.classList.remove('cache'); prog.firstElementChild.style.width = '10%';
    try {
      if (!ext || blob.size > 10 * 1024 * 1024) {
        // Format non accepté ou fichier trop lourd : conversion dans l'application
        const son = await decoderAudio(blob);
        dureeSec = dureeSec || Math.round(son.duration);
        const r = await convertirAudio(blob, son, (x) => { prog.firstElementChild.style.width = Math.round(10 + x * 50) + '%'; });
        fichier = r.fichier; type = r.type; ext = r.ext;
        if (fichier.size > 10 * 1024 * 1024) throw new Error('Audio trop long pour un message (10 Mo maximum).');
      }
      if (!dureeSec) { try { dureeSec = Math.round((await decoderAudio(fichier)).duration); } catch (_) {} }
      const chemin = `${uid}/${autre}/${Date.now()}.${ext}`;
      prog.firstElementChild.style.width = '65%';
      const up = await sb.storage.from('messages-audio').upload(chemin, fichier, { contentType: type });
      if (up.error) throw up.error;
      const { error: e2 } = await sb.from('messages').insert({ expediteur_id: uid, destinataire_id: autre, contenu: ta.value.trim(), audio_path: chemin, audio_duree: dureeSec || null, reponse_a: reponseA, ...(contexte || {}) });
      if (e2) { sb.storage.from('messages-audio').remove([chemin]); throw e2; }
      ta.value = ''; ta.style.height = 'auto'; choisirReponse(null); if (contexte) oublierContexte();
      prog.firstElementChild.style.width = '100%';
      await charger(true);
    } catch (err) {
      if (/Format illisible/.test(err?.message)) toast('Ce format audio n\'est pas accepté dans les messages. Envoyez un MP3 ou M4A, ou enregistrez un message vocal avec 🎤.', true);
      else erreur(err);
    }
    setTimeout(() => prog.classList.add('cache'), 400);
  };
  $('#btn-joindre-audio').onclick = () => $('#fichier-audio-msg').click();
  $('#fichier-audio-msg').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 60 * 1024 * 1024) return toast('Fichier trop lourd.', true);
    await envoyerAudio(f, null);
  };
  let enreg = null;
  const arreterMicro = () => { try { enreg?.flux.getTracks().forEach((t) => t.stop()); } catch (_) {} clearInterval(enreg?.chrono); $('#zone-enreg')?.classList.add('cache'); $('#form-msg')?.classList.remove('cache'); };
  $('#btn-micro').onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Enregistrement impossible sur ce navigateur : joignez un fichier audio avec 📎.', true);
    let flux;
    // Son plus net : micro en 48 kHz, réduction du bruit et de l'écho, volume réglé automatiquement
    try {
      flux = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: 48000, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .catch(() => navigator.mediaDevices.getUserMedia({ audio: true }));
    }
    catch (_) { return toast('Micro refusé : autorisez le micro pour MongongoWay dans les réglages du téléphone.', true); }
    const types = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t));
    // 128 kb/s (au lieu de 48) : voix claire, et le chant reste fidèle
    const rec = new MediaRecorder(flux, mimeType ? { mimeType, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
    const morceaux = [];
    const debut = Date.now();
    enreg = { rec, flux, annule: false, chrono: setInterval(() => {
      const s = Math.floor((Date.now() - debut) / 1000);
      $('#chrono-enreg').textContent = duree(s);
      if (s >= 300) $('#btn-envoyer-enreg').click();   // 5 minutes maximum
    }, 250) };
    rec.ondataavailable = (ev) => { if (ev.data.size) morceaux.push(ev.data); };
    rec.onstop = () => {
      const e2 = enreg; arreterMicro(); enreg = null;
      if (e2.annule || !morceaux.length) return;
      envoyerAudio(new Blob(morceaux, { type: rec.mimeType || mimeType || 'audio/webm' }), Math.max(1, Math.round((Date.now() - debut) / 1000)));
    };
    rec.start(1000);
    $('#chrono-enreg').textContent = '0:00';
    $('#zone-enreg').classList.remove('cache'); $('#form-msg').classList.add('cache');
  };
  $('#btn-annuler-enreg').onclick = () => { if (enreg) { enreg.annule = true; enreg.rec.state !== 'inactive' ? enreg.rec.stop() : arreterMicro(); } };
  $('#btn-envoyer-enreg').onclick = () => { if (enreg && enreg.rec.state !== 'inactive') enreg.rec.stop(); };
  window.addEventListener('hashchange', function quitter() { window.removeEventListener('hashchange', quitter); if (enreg && enreg.rec.state !== 'inactive') { enreg.annule = true; try { enreg.rec.stop(); } catch (_) {} } });

  // ---------- Supprimer la conversation : pour moi seul ou pour nous deux ----------
  // Blocage entre les deux membres : plus de messages ni d'appels
  sb.rpc('blocage_entre', { a: uid, b: autre }).then(({ data: bloque }) => {
    if (!bloque || !$('#bandeau-blocage')) return;
    const moiQuiBloque = mesBlocages.has(autre);
    $('#bandeau-blocage').innerHTML = `🚫 <span style="flex:1">${moiQuiBloque ? 'Vous avez bloqué ce membre.' : 'Vous ne pouvez pas écrire à ce membre.'}</span>${moiQuiBloque ? '<button class="btn secondaire petit" id="btn-debloquer-conv">Débloquer</button>' : ''}`;
    $('#bandeau-blocage').classList.remove('cache');
    $('#form-msg')?.classList.add('cache');
    ['#btn-appel-audio', '#btn-appel-video'].forEach((x) => $(x)?.classList.add('cache'));
    $('#btn-debloquer-conv')?.addEventListener('click', () => basculerBlocage(autre, p.nom_complet, () => vueConversation(autre)));
  });
  $('#btn-suppr-conv').onclick = () => {
    const nom = esc(p.nom_complet || 'ce membre');
    ouvrirModale(`
      <h2 style="margin-top:0">Supprimer la conversation ?</h2>
      <p class="doux petit">Choisissez pour qui la conversation avec <b>${nom}</b> doit disparaître.</p>
      <button class="carte choix-suppr" data-pour="moi"><b>🙋 Pour moi seul</b><br><span class="doux petit">Elle disparaît de votre téléphone. ${nom} la garde.</span></button>
      <button class="carte choix-suppr" data-pour="tous"><b>👥 Pour nous deux</b><br><span class="doux petit">Tous les messages et les audios sont effacés chez vous et chez ${nom}. C'est définitif.</span></button>
      <button class="btn secondaire plein" style="margin-top:6px" data-fermer>Annuler</button>`);
    $$('#modale [data-pour]').forEach((b) => b.onclick = async () => {
      const pourTous = b.dataset.pour === 'tous';
      if (pourTous && !confirm(`Effacer définitivement toute la conversation pour vous et pour ${p.nom_complet || 'ce membre'} ?`)) return;
      $$('#modale [data-pour]').forEach((x) => x.disabled = true);
      const { data: audios, error: e3 } = await sb.rpc('supprimer_conversation', { p_autre: autre, p_pour_tous: pourTous });
      if (e3) { $$('#modale [data-pour]').forEach((x) => x.disabled = false); return erreur(e3); }
      const fichiers = (audios || []).map((x) => (typeof x === 'string' ? x : x?.supprimer_conversation)).filter(Boolean);
      if (fichiers.length) await sb.storage.from('messages-audio').remove(fichiers);
      fermerModale();
      clearInterval(minuterieConversation);
      majBadgeMessages();
      toast(pourTous ? 'Conversation supprimée pour vous deux.' : 'Conversation supprimée de votre côté.');
      location.hash = '#/messages';
    });
  };

  $('#form-msg').onsubmit = async (e) => {
    e.preventDefault();
    const contenu = ta.value.trim();
    if (!contenu) return;
    const b = e.submitter || $('#form-msg button'); b.disabled = true;
    const { error: e2 } = await sb.from('messages').insert({ expediteur_id: uid, destinataire_id: autre, contenu, reponse_a: reponseA, ...(contexte || {}) });
    b.disabled = false;
    if (e2) return erreur(e2);
    ta.value = ''; ta.style.height = 'auto'; choisirReponse(null); if (contexte) oublierContexte(); ta.focus();
    await charger(true);
  };
  // Glisser une bulle vers la droite = répondre à ce message
  (() => {
    const fil = $('#fil-messages'); let d = null;
    fil.addEventListener('touchstart', (e) => {
      const bl = e.target.closest('.bulle'); if (!bl || e.target.closest('.va-barre')) return;
      d = { bl, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, actif: false };
    }, { passive: true });
    fil.addEventListener('touchmove', (e) => {
      if (!d) return;
      const dx = e.touches[0].clientX - d.x, dy = e.touches[0].clientY - d.y;
      if (!d.actif) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { d = null; return; } if (dx > 12) d.actif = true; }
      if (d.actif) { d.dx = Math.max(0, Math.min(dx, 90)); d.bl.style.transform = `translateX(${d.dx}px)`; d.bl.classList.toggle('glisse-ok', d.dx > 60); }
    }, { passive: true });
    const fin = () => {
      if (!d) return;
      const { bl, dx, actif } = d; d = null;
      bl.style.transition = 'transform .2s'; bl.style.transform = ''; setTimeout(() => { bl.style.transition = ''; bl.classList.remove('glisse-ok'); }, 220);
      if (actif && dx > 60) { const m = messages.find((x) => x.id === bl.dataset.msg); if (m) { choisirReponse(m); if (navigator.vibrate) navigator.vibrate(15); } bl.dataset.glisse = '1'; setTimeout(() => delete bl.dataset.glisse, 400); }
    };
    fil.addEventListener('touchend', fin); fil.addEventListener('touchcancel', fin);
  })();
  // Modifier un message texte pendant 15 minutes après l'envoi
  const DELAI_MODIF = 15 * 60000;
  const peutModifier = (m) => m.expediteur_id === uid && !m.estAppel && !!m.contenu?.trim() && Date.now() - new Date(m.cree_le).getTime() < DELAI_MODIF;
  const minutesRestantes = (m) => Math.max(1, Math.ceil((DELAI_MODIF - (Date.now() - new Date(m.cree_le).getTime())) / 60000));
  const modifierMessage = (m) => {
    if (!peutModifier(m)) return toast('Le délai de 15 minutes pour modifier ce message est dépassé.', true);
    ouvrirModale(`<h2 style="margin-top:0">✏ Modifier le message</h2>
      <textarea id="texte-modif" class="zone-ecrire" maxlength="4000" rows="3">${esc(m.contenu)}</textarea>
      <p class="doux petit">Encore ${minutesRestantes(m)} min pour modifier. ${esc((p.nom_complet || '').split(' ')[0] || 'Votre correspondant')} verra la mention « modifié ».</p>
      <button class="btn plein" id="ok-modif">Enregistrer</button>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    const t = $('#texte-modif'); ajusterZone(t); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    $('#ok-modif').onclick = async () => {
      const nouveau = t.value.trim(); if (!nouveau) return toast('Le message ne peut pas être vide.', true);
      if (nouveau === m.contenu) return fermerModale();
      const b = $('#ok-modif'); b.disabled = true;
      const { data, error } = await sb.rpc('modifier_message', { p_id: m.id, p_contenu: nouveau });
      b.disabled = false;
      if (error) return erreur(error);
      fermerModale(); toast('✓ Message modifié.'); charger(false);
    };
  };
  // Appui long sur une bulle : réagir (emoji), répondre, copier, supprimer
  activerAppuiLong($('#fil-messages'), '.bulle[data-msg]', (bl) => {
    const m = messages.find((x) => x.id === bl.dataset.msg); if (!m) return;
    const actions = [{ libelle: '↩ Répondre', faire: () => choisirReponse(m) }];
    if (m.contenu?.trim()) actions.push(actionCopier(m.contenu.trim()));
    if (peutModifier(m)) actions.push({ libelle: '✏ Modifier', faire: () => modifierMessage(m) });
    if (m.expediteur_id === uid) actions.push({ libelle: '🗑 Supprimer', faire: () => { bl.click(); setTimeout(() => $('#suppr-msg')?.click(), 50); } });
    ouvrirBarreReac(bl, 'message', m.id, actions);
  });
  $('#fil-messages').onclick = (e) => {
    if (e.target.closest('[data-glisse]')) return;
    const rappel = e.target.closest('[data-rappel]');
    if (rappel) return lancerAppel(autre, p.nom_complet, rappel.dataset.rappel === 'video' ? 'video' : 'audio');
    // Toucher la citation : on remonte au message d'origine
    const aller = e.target.closest('[data-aller]');
    if (aller) {
      const cible = $(`#fil-messages [data-msg="${aller.dataset.aller}"]`);
      if (cible) { cible.scrollIntoView({ behavior: 'smooth', block: 'center' }); cible.classList.add('cible'); setTimeout(() => cible.classList.remove('cible'), 1600); }
      else toast('Ce message n\'est plus disponible.');
      return;
    }
    const bl = e.target.closest('.bulle');
    if (!bl || e.target.closest('audio')) return;
    const m = messages.find((x) => x.id === bl.dataset.msg);
    if (!m) return;
    const amoi = m.expediteur_id === uid;
    ouvrirModale(`<div class="citation" style="margin-bottom:12px">${resume(m)}</div>
      <button class="btn plein" id="repondre-msg">↩ Répondre${m.audio_path ? ' à ce message vocal' : ''}</button>
      ${peutModifier(m) ? `<button class="btn secondaire plein" style="margin-top:10px" id="modif-msg">✏ Modifier <span class="doux petit">(encore ${minutesRestantes(m)} min)</span></button>` : ''}
      ${amoi ? '<button class="btn danger plein" style="margin-top:10px" id="suppr-msg">🗑 Supprimer ce message</button>' : ''}
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#repondre-msg').onclick = () => { fermerModale(); choisirReponse(m); };
    $('#modif-msg')?.addEventListener('click', () => modifierMessage(m));
    $('#suppr-msg')?.addEventListener('click', () => {
    ouvrirModale(`<h2 style="margin-top:0">Supprimer ce message ?</h2><p class="doux">Il disparaîtra aussi chez ${esc(p.nom_complet || 'le destinataire')}.</p>
      <button class="btn danger plein" id="ok-suppr-msg">Supprimer</button><button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#ok-suppr-msg').onclick = async () => {
      const m = messages.find((x) => x.id === bl.dataset.msg);
      const { error: e3 } = await sb.from('messages').delete().eq('id', bl.dataset.msg);
      if (e3) return erreur(e3);
      if (m?.audio_path) sb.storage.from('messages-audio').remove([m.audio_path]);
      if (reponseA === m?.id) choisirReponse(null);
      fermerModale(); charger(true);
    };
    });
  };
}

// =========================================================
// APPELS AUDIO ET VIDÉO (WebRTC) ENTRE MEMBRES
// - La voix et l'image passent directement d'un téléphone à l'autre (chiffrées),
//   ou par le relais Cloudflare quand le réseau mobile l'exige. Rien n'est enregistré.
// - Supabase sert à faire sonner (table « appels » + temps réel) et à échanger
//   les informations de connexion (canal « appel-<id> »).
// =========================================================
const DELAI_SONNERIE = 60000;   // 1 minute : le temps de voir la notification et d'ouvrir l'appel
let appelEnCours = null;
window.__appelEnCours = () => appelEnCours;   // diagnostic
let serveursIceCache = null;

async function serveursIce() {
  if (serveursIceCache && serveursIceCache.expire > Date.now()) return serveursIceCache.liste;
  let liste = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  try {
    const { data } = await sb.functions.invoke('identifiants-appel', { body: {} });
    if (data?.iceServers?.length) liste = data.iceServers;
  } catch (_) {}
  serveursIceCache = { liste, expire: Date.now() + 12 * 3600e3 };
  return liste;
}

// ---------- Sonnerie : chanson choisie (lue en ligne, rien n'est enregistré) ou bips générés ----------
const CLE_SONNERIE = 'mw-sonnerie';
const lireSonnerie = () => { try { return JSON.parse(localStorage.getItem(CLE_SONNERIE) || 'null'); } catch (_) { return null; } };
function sonnerieChanson(choix, { vibrer: avecVibreur = true } = {}) {
  let arret = false, son = null, secours = null, vib = null;
  const stop = () => { arret = true; clearInterval(vib); try { navigator.vibrate?.(0); } catch (_) {} if (son) { son.pause(); son.removeAttribute('src'); son.load(); } secours?.(); };
  try { if (!audio.paused) audio.pause(); } catch (_) {}
  const vibrer = () => { try { navigator.vibrate?.([400, 200, 400]); } catch (_) {} };
  if (avecVibreur) { vibrer(); vib = setInterval(vibrer, 1600); }
  const basculer = () => { if (!arret && !secours && avecVibreur) { son?.pause(); secours = sonnerieBips('entrant'); } };
  const garde = setTimeout(basculer, 6000);   // réseau trop lent : les bips habituels prennent le relais
  urlAudio({ id: choix.id, audio_path: choix.audio_path, video_path: choix.video_path }).then((url) => {
    if (arret) return;
    son = new Audio(); son.preload = 'auto'; son.loop = false; son.volume = 1;
    const debut = Number(choix.debut) || 0;
    son.addEventListener('loadedmetadata', () => { try { son.currentTime = Math.min(debut, Math.max(0, (son.duration || 0) - 5)); } catch (_) {} }, { once: true });
    son.addEventListener('playing', () => clearTimeout(garde), { once: true });
    son.addEventListener('ended', () => { if (!arret) { son.currentTime = debut; son.play().catch(() => {}); } });
    son.onerror = () => { clearTimeout(garde); basculer(); };
    son.src = url;
    son.play().catch(() => { clearTimeout(garde); basculer(); });
  }).catch(() => { clearTimeout(garde); basculer(); });
  return () => { clearTimeout(garde); stop(); };
}
function sonnerie(type = 'entrant') {
  const choix = type === 'entrant' ? lireSonnerie() : null;
  return choix?.id ? sonnerieChanson(choix) : sonnerieBips(type);
}
function sonnerieBips(type = 'entrant') {
  let ctx = null, arret = false, minut = null;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return () => {}; }
  const bip = () => {
    if (arret) return;
    const t = ctx.currentTime;
    const notes = type === 'entrant' ? [[659, 0], [784, 0.18], [988, 0.36]] : [[440, 0], [440, 0.45]];
    for (const [f, d] of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(type === 'entrant' ? 0.25 : 0.08, t + d + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + (type === 'entrant' ? 0.16 : 0.4));
      o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.45);
    }
    if (type === 'entrant') try { navigator.vibrate?.([400, 200, 400]); } catch (_) {}
    minut = setTimeout(bip, type === 'entrant' ? 1600 : 3000);
  };
  ctx.resume?.().catch(() => {});
  bip();
  return () => { arret = true; clearTimeout(minut); try { navigator.vibrate?.(0); } catch (_) {} try { if (ctx.state !== 'closed') ctx.close().catch(() => {}); } catch (_) {} };
}

// ---------- Écran d'appel ----------
function ecranAppel(a) {
  document.getElementById('ecran-appel')?.remove();
  const el = document.createElement('div');
  el.id = 'ecran-appel';
  el.className = 'ecran-appel ' + (a.type === 'video' ? 'video' : 'audio');
  el.innerHTML = `
    <video id="video-distante" autoplay playsinline></video>
    <audio id="audio-distant" autoplay></audio>
    <video id="video-locale" autoplay playsinline muted></video>
    <button type="button" class="appel-reduire cache" id="appel-reduire" title="Réduire l'appel et utiliser l'application">⌄ Réduire</button>
    <div class="appel-haut">
      <div class="appel-avatar">${esc((a.nom || '?').charAt(0).toUpperCase())}</div>
      <div class="appel-nom">${esc(a.nom || 'Membre')}</div>
      <div class="appel-etat" id="appel-etat">…</div>
      <div class="appel-muet cache" id="appel-muet">🔇 ${esc((a.nom || 'Le membre').split(' ')[0])} a coupé son micro</div>
      <div class="appel-moi-muet cache" id="appel-moi-muet">🔇 Votre micro est coupé</div>
    </div>
    <div class="appel-boutons" id="appel-boutons"></div>`;
  document.body.appendChild(el);
  document.body.classList.add('en-appel');
  // Réduire : l'appel continue dans une petite bulle, on peut utiliser le reste de l'application
  $('#appel-reduire', el).onclick = (e) => { e.stopPropagation(); reduireAppel(true); };
  el.addEventListener('click', (e) => { if (el.classList.contains('reduit') && !e.target.closest('[data-act]')) reduireAppel(false); });
  return el;
}
function reduireAppel(oui) {
  const el = $('#ecran-appel'); if (!el) return;
  el.classList.toggle('reduit', oui);
  document.body.classList.toggle('en-appel', !oui);
  document.body.classList.toggle('appel-reduit', oui);
}
// Sortie du son : écouteur (contre l'oreille) ou haut-parleur.
// Sur Android, Chrome suit le « micro » choisi : « Headset earpiece » = écouteur, « Speakerphone » = haut-parleur.
async function choisirSortie(c, hautParleur) {
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    const motif = hautParleur ? /speaker|haut.?parleur/i : /earpiece|[ée]couteur|combin[ée]|receiver/i;
    const cible = devs.find((d) => d.kind === 'audioinput' && motif.test(d.label));
    if (cible) {
      const nf = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: cible.deviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const nt = nf.getAudioTracks()[0], anc = c.flux.getAudioTracks()[0];
      if (anc) nt.enabled = anc.enabled;
      await c.pc?.getSenders().find((x) => x.track?.kind === 'audio')?.replaceTrack(nt);
      if (anc) { c.flux.removeTrack(anc); anc.stop(); }
      c.flux.addTrack(nt);
      return true;
    }
    const el = c.type === 'video' ? $('#video-distante') : $('#audio-distant');
    const sortie = devs.find((d) => d.kind === 'audiooutput' && motif.test(d.label));
    if (sortie && el?.setSinkId) { await el.setSinkId(sortie.deviceId); return true; }
  } catch (e) { console.warn('sortie audio', e); }
  return false;
}
function etatAppel(t) { const e = $('#appel-etat'); if (e) e.textContent = t; }
function boutonsAppel(html) { const b = $('#appel-boutons'); if (b) b.innerHTML = html; }

async function obtenirMedias(type) {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const video = type === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : false;
  try { return await navigator.mediaDevices.getUserMedia({ audio, video }); }
  catch (e) {
    if (type === 'video') {   // pas de caméra : on bascule en audio
      try { const f = await navigator.mediaDevices.getUserMedia({ audio }); toast('Caméra indisponible : appel en audio seulement.'); return f; } catch (_) {}
    }
    throw new Error('Micro' + (type === 'video' ? ' ou caméra' : '') + ' refusé : autorisez-les pour MongongoWay dans les réglages du téléphone.');
  }
}

// Connexion WebRTC + échange des informations par le canal temps réel de l'appel
async function preparerConnexion(c) {
  const pc = new RTCPeerConnection({ iceServers: await serveursIce() });
  c.pc = pc;
  c.candidatsEnAttente = [];
  c.flux.getTracks().forEach((t) => pc.addTrack(t, c.flux));
  pc.onicecandidate = (e) => { if (e.candidate) c.canal.send({ type: 'broadcast', event: 'ice', payload: { de: c.role, candidat: e.candidate.toJSON() } }); };
  pc.ontrack = (e) => {
    const flux = e.streams[0] || new MediaStream([e.track]);
    if (c.type === 'video') {
      const v = $('#video-distante'); if (v && v.srcObject !== flux) { v.srcObject = flux; v.play?.().catch(() => {}); }
      if (e.track.kind === 'video') $('#ecran-appel')?.classList.add('image-distante');
    }
    else { const a = $('#audio-distant'); if (a && a.srcObject !== flux) { a.srcObject = flux; a.play?.().catch(() => {}); } }
  };
  pc.onconnectionstatechange = () => {
    const s = pc.connectionState;
    if (s === 'connected') { if (!c.debut) { c.debut = Date.now(); chrono(c); } clearTimeout(c.minuterieReseau); }
    else if (s === 'disconnected') { etatAppel('Reconnexion…'); c.minuterieReseau = setTimeout(() => { if (pc.connectionState !== 'connected') finAppel('Connexion perdue.'); }, 15000); }
    else if (s === 'failed') finAppel('Connexion impossible : le réseau bloque l\'appel.');
  };
  return pc;
}
async function ajouterCandidat(c, cand) {
  if (!c.pc || !c.pc.remoteDescription) { c.candidatsEnAttente.push(cand); return; }
  try { await c.pc.addIceCandidate(cand); } catch (_) {}
}
async function viderCandidats(c) { for (const x of c.candidatsEnAttente.splice(0)) { try { await c.pc.addIceCandidate(x); } catch (_) {} } }

function ouvrirCanal(c) {
  return new Promise((ok) => {
    c.canal = sb.channel('appel-' + c.id, { config: { broadcast: { self: false } } });
    c.canal
      .on('broadcast', { event: 'pret' }, async () => {
        if (c.role !== 'appelant' || c.offreEnvoyee) return;
        c.offreEnvoyee = true;
        c.arreterSonnerie?.(); etatAppel('Connexion…');
        await preparerConnexion(c);
        const offre = await c.pc.createOffer();
        await c.pc.setLocalDescription(offre);
        c.canal.send({ type: 'broadcast', event: 'offre', payload: { sdp: c.pc.localDescription.toJSON() } });
      })
      .on('broadcast', { event: 'offre' }, async ({ payload }) => {
        if (c.role !== 'appele' || !c.pc) return;
        await c.pc.setRemoteDescription(payload.sdp);
        await viderCandidats(c);
        const rep = await c.pc.createAnswer();
        await c.pc.setLocalDescription(rep);
        c.canal.send({ type: 'broadcast', event: 'reponse', payload: { sdp: c.pc.localDescription.toJSON() } });
      })
      .on('broadcast', { event: 'reponse' }, async ({ payload }) => {
        if (c.role !== 'appelant' || !c.pc) return;
        await c.pc.setRemoteDescription(payload.sdp);
        await viderCandidats(c);
      })
      .on('broadcast', { event: 'ice' }, ({ payload }) => { if (payload.de !== c.role) ajouterCandidat(c, payload.candidat); })
      .on('broadcast', { event: 'fin' }, ({ payload }) => finAppel(payload?.raison || 'Appel terminé.', false))
      .on('broadcast', { event: 'micro' }, ({ payload }) => { c.autreMuet = !!payload?.coupe; $('#appel-muet')?.classList.toggle('cache', !c.autreMuet); $('#ecran-appel')?.classList.toggle('autre-muet', c.autreMuet); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'appels', filter: `id=eq.${c.id}` }, ({ new: n }) => {
        if (n.statut === 'refuse' && c.role === 'appelant') finAppel(`${c.nom || 'Le membre'} a refusé l'appel.`, false);
        else if (n.statut === 'annule' && c.role === 'appele') finAppel('Appel annulé.', false);
        else if (['termine', 'manque'].includes(n.statut) && !c.fini) finAppel('Appel terminé.', false);
      })
      .subscribe((s) => { if (s === 'SUBSCRIBED') ok(); });
    setTimeout(ok, 6000);
  });
}

function chrono(c) {
  clearInterval(c.minuterieChrono);
  const maj = () => etatAppel(duree(Math.floor((Date.now() - c.debut) / 1000)));
  maj(); c.minuterieChrono = setInterval(maj, 1000);
  boutonsEnCours(c);
}
function boutonsEnCours(c) {
  const video = c.type === 'video';
  boutonsAppel(`
    <button class="rond-appel ${c.micCoupe ? 'coupe' : ''}" data-act="micro" title="Couper le micro"><span>${c.micCoupe ? '🔇' : '🎙'}</span><small>${c.micCoupe ? 'Micro coupé' : 'Micro'}</small></button>
    <button class="rond-appel ${c.hautParleur ? 'actif' : ''}" data-act="hp" title="Haut-parleur"><span>${c.hautParleur ? '🔊' : '🔈'}</span><small>${c.hautParleur ? 'Haut-parleur' : 'Écouteur'}</small></button>
    ${video ? '<button class="rond-appel" data-act="camera" title="Couper la caméra"><span>📷</span><small>Caméra</small></button><button class="rond-appel" data-act="tourner" title="Changer de caméra"><span>🔄</span><small>Tourner</small></button>' : ''}
    <button class="rond-appel rouge" data-act="raccrocher" title="Raccrocher"><span>✆</span><small>Raccrocher</small></button>`);
  $('#appel-reduire')?.classList.remove('cache');
  $('#appel-boutons').onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'raccrocher') return finAppel('Appel terminé.');
    if (act === 'micro') {
      const t = c.flux.getAudioTracks()[0]; if (!t) return;
      t.enabled = !t.enabled; c.micCoupe = !t.enabled;
      try { c.canal?.send({ type: 'broadcast', event: 'micro', payload: { coupe: c.micCoupe } }); } catch (_) {}   // l'autre est prévenu
      $('#appel-moi-muet')?.classList.toggle('cache', !c.micCoupe);
      return boutonsEnCours(c);
    }
    if (act === 'hp') {
      const voulu = !c.hautParleur;
      if (await choisirSortie(c, voulu)) { c.hautParleur = voulu; toast(voulu ? '🔊 Haut-parleur activé' : '🔈 Son dans l\'écouteur'); return boutonsEnCours(c); }
      return toast('Ce téléphone ne permet pas de changer la sortie du son depuis l\'application.', true);
    }
    if (act === 'camera') { const t = c.flux.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; b.classList.toggle('coupe', !t.enabled); } }
    if (act === 'tourner') {
      try {
        c.face = c.face === 'environment' ? 'user' : 'environment';
        const nf = await navigator.mediaDevices.getUserMedia({ video: { facingMode: c.face, width: { ideal: 640 }, height: { ideal: 480 } } });
        const nt = nf.getVideoTracks()[0];
        const ancien = c.flux.getVideoTracks()[0];
        await c.pc.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(nt);
        if (ancien) { c.flux.removeTrack(ancien); ancien.stop(); }
        c.flux.addTrack(nt); $('#video-locale').srcObject = c.flux; if (c.flux.getVideoTracks().length) $('#ecran-appel')?.classList.add('image-locale');
      } catch (_) { toast('Impossible de changer de caméra.', true); }
    }
  };
}

async function finAppel(raison = 'Appel terminé.', prevenir = true) {
  const c = appelEnCours;
  if (!c || c.fini) return;
  c.fini = true;
  c.arreterSonnerie?.();
  clearTimeout(c.minuterieSonnerie); clearInterval(c.minuterieChrono); clearTimeout(c.minuterieReseau);
  const statut = c.debut || c.pc?.connectionState === 'connected' ? 'termine'
    : c.role === 'appelant' ? (c.expire ? 'manque' : 'annule') : (c.refuse ? 'refuse' : 'manque');
  if (prevenir) { try { c.canal?.send({ type: 'broadcast', event: 'fin', payload: { raison: c.debut ? 'Appel terminé.' : raison } }); } catch (_) {} }
  sb.from('appels').update({ statut }).eq('id', c.id).then(() => {});
  try { c.flux?.getTracks().forEach((t) => t.stop()); } catch (_) {}
  try { c.pc?.close(); } catch (_) {}
  try { c.verrou?.release(); } catch (_) {}
  setTimeout(() => { try { sb.removeChannel(c.canal); } catch (_) {} }, 800);
  const d = c.debut ? Math.floor((Date.now() - c.debut) / 1000) : 0;
  etatAppel(d ? `${raison} · ${duree(d)}` : raison);
  boutonsAppel('');
  setTimeout(() => {
    $('#ecran-appel')?.remove(); document.body.classList.remove('en-appel', 'appel-reduit');
    if (appelEnCours === c) appelEnCours = null;
    if (location.hash.startsWith('#/messages/') && typeof window.__rafraichirConversation === 'function') window.__rafraichirConversation();
  }, 1600);
}

// ---------- Appeler ----------
async function lancerAppel(autreId, nom, type = 'audio') {
  if (!contactDirectPermis(autreId)) return toast(`${nom || 'Cette page'} ne reçoit pas d'appel. Laissez-lui un message sur sa page.`, true);
  if (appelEnCours) return toast('Un appel est déjà en cours.', true);
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) return toast('Les appels ne sont pas possibles sur ce navigateur.', true);
  const c = { role: 'appelant', autreId, nom, type };
  appelEnCours = c;
  ecranAppel(c); etatAppel('Préparation…');
  boutonsAppel('<button class="rond-appel rouge" data-act="annuler" title="Annuler">✆</button>');
  $('#appel-boutons').onclick = () => finAppel('Appel annulé.');
  try {
    c.flux = await obtenirMedias(type);
    if (!c.flux.getVideoTracks().length) { c.type = 'audio'; $('#ecran-appel').className = 'ecran-appel audio'; }
    c.hautParleur = c.type === 'video';
    if (!c.hautParleur) await choisirSortie(c, false);   // appel audio : d'abord l'écouteur
    $('#video-locale').srcObject = c.flux; if (c.flux.getVideoTracks().length) $('#ecran-appel')?.classList.add('image-locale');
    if (c.fini) return;
    const { data, error } = await sb.from('appels').insert({ appelant_id: etat.session.user.id, appele_id: autreId, type: c.type }).select('id').single();
    if (error) throw error;
    c.id = data.id;
    try { c.verrou = await navigator.wakeLock?.request('screen'); } catch (_) {}
    await ouvrirCanal(c);
    if (c.fini) return;
    if (!c.offreEnvoyee) { etatAppel(c.type === 'video' ? 'Appel vidéo… ça sonne' : 'Appel… ça sonne'); c.arreterSonnerie = sonnerie('sortant'); }
    c.minuterieSonnerie = setTimeout(() => { if (!c.offreEnvoyee && !c.fini) { c.expire = true; finAppel('Pas de réponse.'); } }, DELAI_SONNERIE);
  } catch (e) {
    erreur(e);
    finAppel(e?.message || 'Appel impossible.', false);
  }
}

// ---------- Recevoir ----------
async function appelEntrant(a) {
  if (!a || a.appele_id !== etat.session?.user?.id || a.statut !== 'sonne') return;
  if (Date.now() - new Date(a.cree_le).getTime() > DELAI_SONNERIE) return;
  if (appelEnCours) { if (appelEnCours.id !== a.id) sb.from('appels').update({ statut: 'manque' }).eq('id', a.id).then(() => {}); return; }
  const { data: p } = await sb.from('profils').select('nom_complet, photo_path').eq('id', a.appelant_id).maybeSingle();
  const c = { role: 'appele', id: a.id, autreId: a.appelant_id, nom: p?.nom_complet || 'Un membre', type: a.type };
  appelEnCours = c;
  ecranAppel(c);
  etatAppel(c.type === 'video' ? '🎥 Appel vidéo entrant' : '📞 Appel entrant');
  boutonsAppel(`
    <button class="rond-appel rouge" data-act="refuser" title="Refuser">✆</button>
    ${c.type === 'video' ? '<button class="rond-appel vert" data-act="audio" title="Répondre sans caméra">🎙</button>' : ''}
    <button class="rond-appel vert" data-act="decrocher" title="Décrocher">${c.type === 'video' ? '🎥' : '📞'}</button>`);
  c.arreterSonnerie = sonnerie('entrant');
  c.minuterieSonnerie = setTimeout(() => { if (!c.pc && !c.fini) finAppel('Appel manqué.', false); }, Math.max(3000, DELAI_SONNERIE - (Date.now() - new Date(a.cree_le).getTime())));
  // L'appelant peut annuler pendant que ça sonne
  c.canal = null;
  const surveiller = sb.channel('appel-statut-' + a.id)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'appels', filter: `id=eq.${a.id}` }, ({ new: n }) => {
      if (!c.pc && ['annule', 'manque', 'termine'].includes(n.statut)) finAppel('Appel annulé.', false);
    }).subscribe();
  c.surveiller = surveiller;
  $('#appel-boutons').onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'refuser') { c.refuse = true; try { sb.removeChannel(surveiller); } catch (_) {} return finAppel('Appel refusé.', false); }
    c.arreterSonnerie?.(); clearTimeout(c.minuterieSonnerie);
    try { sb.removeChannel(surveiller); } catch (_) {}
    boutonsAppel(''); etatAppel('Connexion…');
    try {
      if (b.dataset.act === 'audio') c.type = 'audio_seul';
      c.flux = await obtenirMedias(b.dataset.act === 'audio' ? 'audio' : c.type);
      c.hautParleur = c.type === 'video' && b.dataset.act !== 'audio';
      if (!c.hautParleur) await choisirSortie(c, false);   // appel audio : d'abord l'écouteur
      if (c.type === 'audio_seul') c.type = 'video';   // on reçoit quand même l'image de l'autre
      $('#video-locale').srcObject = c.flux; if (c.flux.getVideoTracks().length) $('#ecran-appel')?.classList.add('image-locale');
      try { c.verrou = await navigator.wakeLock?.request('screen'); } catch (_) {}
      const { error } = await sb.from('appels').update({ statut: 'en_cours' }).eq('id', c.id);
      if (error) throw error;
      await preparerConnexion(c);
      await ouvrirCanal(c);
      c.canal.send({ type: 'broadcast', event: 'pret', payload: {} });
      // Si le premier signal se perd, on le renvoie
      c.relance = setInterval(() => { if (c.pc?.remoteDescription || c.fini) return clearInterval(c.relance); c.canal.send({ type: 'broadcast', event: 'pret', payload: {} }); }, 2000);
      setTimeout(() => clearInterval(c.relance), 20000);
    } catch (err) { erreur(err); finAppel(err?.message || 'Appel impossible.'); }
  };
}

let canalAppelsEntrants = null;
async function ecouterAppelsEntrants() {
  const uid = etat.session?.user?.id;
  if (!uid || canalAppelsEntrants?.uid === uid || typeof sb.channel !== 'function') return;
  try { if (canalAppelsEntrants) sb.removeChannel(canalAppelsEntrants.canal); } catch (_) {}
  const canal = sb.channel('appels-entrants-' + uid)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'appels', filter: `appele_id=eq.${uid}` }, ({ new: a }) => appelEntrant(a))
    .subscribe();
  canalAppelsEntrants = { uid, canal };
  verifierAppelEnAttente();
}
// À l'ouverture (ou au retour dans l'application) : un appel sonne-t-il encore ?
async function verifierAppelEnAttente() {
  const uid = etat.session?.user?.id;
  if (!uid || appelEnCours) return;
  const { data } = await sb.from('appels').select('*').eq('appele_id', uid).eq('statut', 'sonne')
    .gte('cree_le', new Date(Date.now() - DELAI_SONNERIE).toISOString()).order('cree_le', { ascending: false }).limit(1);
  if (data?.[0]) appelEntrant(data[0]);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierAppelEnAttente(); });

// Lien d'une notification d'appel : #/appel/<id>
async function vueAppel(id) {
  const { data: a } = await sb.from('appels').select('*').eq('id', id).maybeSingle();
  const autre = a ? (a.appelant_id === etat.session.user.id ? a.appele_id : a.appelant_id) : null;
  location.replace(autre ? `#/messages/${autre}` : '#/messages');
  if (a) setTimeout(() => appelEntrant(a), 600);
}

// =========================================================
// ENVOI DE PHOTOS (publications, récits, annonces)
// =========================================================
// ---------- Photos d'une activité ou d'une expérience (4 au maximum) ----------
const miniPhotos = (photos) => (photos?.length ? `<div class="mini-photos" data-photos="${esc(JSON.stringify(photos))}">${photos.map((c, i) => `<img src="${esc(urlImagePub(c))}" alt="" loading="lazy" data-mini="${i}">`).join('')}</div>` : '');
document.addEventListener('click', (e) => {
  const img = e.target.closest('.mini-photos [data-mini]'); if (!img) return;
  e.preventDefault(); e.stopPropagation();
  try { visionneuse(JSON.parse(img.parentElement.dataset.photos), Number(img.dataset.mini)); } catch (_) {}
}, true);
const zonePhotos = (id, max = 4) => `<label>Photos de vos réalisations (facultatif, ${max} max.)</label>
  <div class="photos-form" id="${id}"></div>
  <label class="lien-photo" style="display:inline-block;margin:6px 0 0">📷 Ajouter des photos<input type="file" accept="image/*" multiple class="cache" id="${id}-fichiers"></label>`;
function brancherZonePhotos(id, existantes = [], max = 4) {
  const z = { gardees: [...(existantes || [])], nouvelles: [] };
  const dessiner = () => {
    $('#' + id).innerHTML = [...z.gardees.map((c, i) => `<figure><img src="${esc(urlImagePub(c))}" alt=""><button type="button" data-g="${i}" title="Retirer">×</button></figure>`),
      ...z.nouvelles.map((f, i) => `<figure><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-n="${i}" title="Retirer">×</button></figure>`)].join('')
      || '<span class="doux petit">Aucune photo.</span>';
    $('#' + id + '-fichiers').parentElement.classList.toggle('cache', z.gardees.length + z.nouvelles.length >= max);
  };
  $('#' + id).onclick = (e) => {
    const g = e.target.closest('[data-g]'), n = e.target.closest('[data-n]');
    if (g) { z.gardees.splice(Number(g.dataset.g), 1); dessiner(); }
    if (n) { z.nouvelles.splice(Number(n.dataset.n), 1); dessiner(); }
  };
  $('#' + id + '-fichiers').onchange = async (e) => {
    for (const f of e.target.files) {
      if (z.gardees.length + z.nouvelles.length >= max) { toast(`${max} photos au maximum.`, true); break; }
      try { z.nouvelles.push(await preparerPhoto(f)); } catch (err) { toast(err.message, true); }
    }
    e.target.value = ''; dessiner();
  };
  dessiner();
  // Envoie les nouvelles photos : renvoie la liste finale, les nouvelles (à effacer en cas d'échec) et les retirées (à effacer après succès)
  z.envoyer = async (bouton, prefixe) => {
    const neuves = z.nouvelles.length ? await televerserPhotos(z.nouvelles, bouton, prefixe) : [];
    return { photos: [...z.gardees, ...neuves], neuves, retirees: (existantes || []).filter((c) => !z.gardees.includes(c)) };
  };
  return z;
}
async function televerserPhotos(fichiers, bouton, prefixe = '') {
  const uid = etat.session.user.id;
  const chemins = [];
  for (let i = 0; i < fichiers.length; i++) {
    if (bouton) bouton.textContent = `Envoi des photos ${i + 1}/${fichiers.length}…`;
    const f = fichiers[i];
    if (f.size > 5 * 1024 * 1024) throw new Error('Une photo est trop lourde (5 Mo max.).');
    const chemin = `${uid}/${prefixe}${Date.now()}-${i}.jpg`;
    const { error } = await sb.storage.from('publications').upload(chemin, f, { contentType: f.type || 'image/jpeg', upsert: true });
    if (error) { if (chemins.length) sb.storage.from('publications').remove(chemins); throw error; }
    chemins.push(chemin);
  }
  return chemins;
}

// =========================================================
// ARCHIVES : événements passés de l'auteur → récit (photos + texte) validé par l'administrateur
// =========================================================
async function evenementsArchives() {
  const uid = etat.session.user.id;
  const [{ data: evts }, { data: recits }] = await Promise.all([
    sb.from('publications').select('id, evt_titre, evt_date, evt_lieu, images, image_path, statut').eq('type', 'evenement').eq('auteur_id', uid)
      .eq('statut', 'publie').lt('evt_date', new Date().toISOString()).order('evt_date', { ascending: false }).limit(100),
    sb.from('publications').select('id, evenement_id, statut, motif_refus, cree_le').eq('auteur_id', uid).not('evenement_id', 'is', null)
  ]);
  const parEvt = {};
  (recits || []).forEach((r) => { if (!parEvt[r.evenement_id] || r.statut !== 'refuse') parEvt[r.evenement_id] = r; });
  // Un événement quitte l'archive dès que son récit est publié
  return (evts || []).map((e) => ({ ...e, recit: parEvt[e.id] || null })).filter((e) => e.recit?.statut !== 'publie');
}
async function compterArchives() {
  try { return (await evenementsArchives()).filter((e) => !e.recit || e.recit.statut === 'refuse').length; } catch (_) { return 0; }
}
async function vueArchives() {
  chargement();
  const liste = await evenementsArchives();
  vue.innerHTML = `
    <h1>Mes événements passés</h1>
    <p class="doux">Racontez comment s'est passé votre événement : ajoutez des photos et un texte. Après validation par l'administrateur, le récit est publié dans l'Actualité, et les membres peuvent le commenter.</p>
    <div id="liste-archives">${liste.map((e) => `
      <div class="carte archive" data-evt="${e.id}">
        <div class="date-evt"><b>${new Date(e.evt_date).getDate()}</b><span>${new Date(e.evt_date).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span></div>
        <div style="flex:1;min-width:0">
          <h3 style="margin:0">${esc(e.evt_titre)}</h3>
          <div class="doux petit">${dateEvenement(e.evt_date)}${e.evt_lieu ? ' · 📍 ' + esc(e.evt_lieu) : ''}</div>
          ${!e.recit ? '<button class="btn petit" data-raconter style="margin-top:10px">📖 Raconter l\'événement</button>'
            : e.recit.statut === 'en_attente' ? '<div class="badge en_attente" style="margin-top:10px">Récit envoyé · en attente de validation</div>'
            : `<div class="badge refuse" style="margin-top:10px">Récit refusé${e.recit.motif_refus ? ' : ' + esc(e.recit.motif_refus) : ''}</div><br><button class="btn petit" data-raconter style="margin-top:8px">📖 Raconter à nouveau</button>`}
        </div>
      </div>`).join('') || '<div class="vide"><span class="grand">📂</span>Aucun événement passé à raconter.<br><span class="petit">Vos événements apparaissent ici dès que leur date est passée.</span></div>'}</div>`;
  $('#liste-archives').onclick = (ev) => {
    const b = ev.target.closest('[data-raconter]');
    if (!b) return;
    const e = liste.find((x) => x.id === b.closest('[data-evt]').dataset.evt);
    formulaireRecit(e);
  };
}
function formulaireRecit(e) {
  ouvrirModale(`
    <h2 style="margin-top:0">📖 Raconter : ${esc(e.evt_titre)}</h2>
    <p class="doux petit">${dateEvenement(e.evt_date)}${e.evt_lieu ? ' · 📍 ' + esc(e.evt_lieu) : ''}</p>
    <label for="recit-texte">Comment s'est passé l'événement ?</label>
    <textarea id="recit-texte" maxlength="3000" rows="6" placeholder="Le déroulement, les moments forts, les témoignages, les remerciements…"></textarea>
    <label>Photos du déroulement (${MAX_PHOTOS} max.)</label>
    <label class="lien-photo" style="display:inline-block;margin:0">📷 Choisir des photos<input type="file" id="recit-photos" accept="image/*" multiple class="cache"></label>
    <div id="recit-apercu" class="apercu-photos"></div>
    <button class="btn plein" id="ok-recit">${estAdmin() ? 'Publier dans l\'Actualité' : 'Envoyer pour validation'}</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  const photos = selecteurPhotos($('#recit-photos'), $('#recit-apercu'));
  $('#ok-recit').onclick = async () => {
    const texte = $('#recit-texte').value.trim();
    const fichiers = photos.fichiers();
    if (!texte) return toast('Écrivez quelques lignes sur le déroulement de l\'événement.', true);
    if (!fichiers.length) return toast('Ajoutez au moins une photo du déroulement.', true);
    const b = $('#ok-recit'); b.disabled = true;
    let images = [];
    try {
      images = await televerserPhotos(fichiers, b, 'recit-');
      const { error } = await sb.from('publications').insert({ auteur_id: etat.session.user.id, type: 'message', texte, images, image_path: images[0] || null, evenement_id: e.id });
      if (error) throw error;
      fermerModale();
      toast(estAdmin() || estModerateur() ? '✓ Récit publié dans l\'Actualité.' : '✓ Récit envoyé. Il sera publié après validation.');
      vueArchives();
    } catch (err) {
      if (images.length) sb.storage.from('publications').remove(images);
      b.disabled = false; b.textContent = estAdmin() ? 'Publier dans l\'Actualité' : 'Envoyer pour validation';
      erreur(err);
    }
  };
}

// =========================================================
// ESPACE AFFAIRES : appels d'offres, offres d'emploi, expertise, marchés et services, ventes et achats
// =========================================================
const CATEGORIES_AFFAIRES = {
  appel_offres: ['📢', 'Appels d\'offres', 'Une organisation (église, entreprise, ONG…) a un travail ou une fourniture à confier et invite des prestataires à proposer leur prix avant une date limite.'],
  offre_emploi: ['🧑‍💼', 'Offres d\'emploi', 'Un employeur cherche une personne à embaucher (poste salarié, stage, temps partiel).'],
  expertise: ['🎓', 'Expertise', 'Un professionnel propose ses compétences : conseil, formation, consultance.'],
  marches_services: ['🏗', 'Marchés et services', 'Prestations proposées : construction, transport, sonorisation, traiteur, entretien…'],
  ventes_achats: ['🛒', 'Ventes et achats', 'Objets ou biens à vendre, ou recherchés pour achat.']
};
// Exemples du formulaire, adaptés à chaque catégorie
const EXEMPLES_AFFAIRES = {
  appel_offres: { titre: 'Ex. : Sonorisation du culte de Noël · Construction d\'un mur de clôture', desc: 'Travail ou fourniture à réaliser, quantités, délai, documents à fournir, critères de choix…', prix: 'Budget prévu (facultatif)', lieu: 'Ex. : Église Theway, Ngaliema', limite: 'Date limite des offres' },
  offre_emploi: { titre: 'Ex. : Recherche comptable · Chauffeur pour une école', desc: 'Missions du poste, profil recherché, horaires, type de contrat, avantages…', prix: 'Salaire proposé (facultatif)', lieu: 'Ex. : Gombe, Kinshasa', limite: 'Date limite de candidature' },
  expertise: { titre: 'Ex. : Consultant en fiscalité · Formation Excel avancé', desc: 'Vos compétences, diplômes, années d\'expérience, ce que vous proposez et pour qui…', prix: 'Tarif (facultatif)', lieu: 'Ex. : Limete, ou en ligne', limite: 'Disponible jusqu\'au (facultatif)' },
  marches_services: { titre: 'Ex. : Traiteur pour mariages · Transport de marchandises', desc: 'Service proposé, zone couverte, délais, références de travaux déjà réalisés…', prix: 'Prix ou à partir de (facultatif)', lieu: 'Ex. : Masina, tout Kinshasa', limite: 'Offre valable jusqu\'au (facultatif)' },
  ventes_achats: { titre: 'Ex. : Clavier Yamaha à vendre · Achète groupe électrogène', desc: 'État, marque, quantité, conditions de vente ou d\'achat…', prix: 'Prix (facultatif)', lieu: 'Ex. : Kinsuka, Ngaliema', limite: 'Date limite (facultatif)' }
};
const urlsAnnonce = (a) => (a.images || []).map((c) => sb.storage.from('publications').getPublicUrl(c).data.publicUrl);
const CAT_CANDIDATURE = ['appel_offres', 'offre_emploi'];
// ---------- Pièces jointes des annonces ----------
const PJ_MAX = 3, PJ_MO = 15;
const PJ_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.rtf,.csv,.zip,image/*';
// Type du fichier (si le téléphone ne le donne pas, on le déduit de l'extension) : le serveur n'accepte que ces types
const TYPES_PJ = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  txt: 'text/plain', rtf: 'application/rtf', csv: 'text/csv', zip: 'application/zip',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif' };
const TYPES_PJ_OK = new Set([...Object.values(TYPES_PJ), 'application/x-zip-compressed', 'text/rtf']);
const typePJ = (f) => (f.type && f.type !== 'application/octet-stream' ? f.type : TYPES_PJ[(f.name.split('.').pop() || '').toLowerCase()] || '');
const tailleLisible = (o) => (o >= 1048576 ? (o / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko');
const nomFichierSur = (n) => sansAccent(n).replace(/[^a-z0-9._-]+/gi, '-').replace(/-+/g, '-').slice(-80) || 'fichier';
const iconePJ = (n) => (/\.pdf$/i.test(n) ? '📕' : /\.(docx?|odt|rtf|txt)$/i.test(n) ? '📘' : /\.(xlsx?|ods|csv)$/i.test(n) ? '📗' : /\.(pptx?)$/i.test(n) ? '📙' : /\.(jpe?g|png|gif|webp|heic)$/i.test(n) ? '🖼' : '📎');
let minuteurPJ = null;
async function remplirPiecesJointes() {
  const zones = $$('[data-pj]:not([data-pj-ok])'); if (!zones.length || !etat.session) return;
  zones.forEach((z) => { z.dataset.pjOk = '1'; });
  const { data } = await sb.from('annonce_fichiers').select('*').in('annonce_id', [...new Set(zones.map((z) => z.dataset.pj))]).order('cree_le');
  zones.forEach((z) => {
    const l = (data || []).filter((f) => f.annonce_id === z.dataset.pj);
    z.innerHTML = l.length ? `<div class="doux petit" style="margin-bottom:4px">📎 Document${l.length > 1 ? 's' : ''} joint${l.length > 1 ? 's' : ''}</div>${l.map((f) => `<button type="button" class="pj-fichier" data-pj-chemin="${esc(f.chemin)}" data-pj-nom="${esc(f.nom)}"><span class="pj-ico">${iconePJ(f.nom)}</span><span class="pj-nom">${esc(f.nom)}</span><small>${tailleLisible(f.taille)}</small><span class="pj-dl">⬇</span></button>`).join('')}` : '';
  });
}
new MutationObserver(() => { clearTimeout(minuteurPJ); minuteurPJ = setTimeout(remplirPiecesJointes, 80); }).observe(document.body, { childList: true, subtree: true });
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-pj-chemin]'); if (!b) return;
  e.stopPropagation(); b.disabled = true;
  const { data, error } = await sb.storage.from('annonces-fichiers').createSignedUrl(b.dataset.pjChemin, 600, { download: b.dataset.pjNom });
  b.disabled = false;
  if (error || !data?.signedUrl) return toast('Téléchargement impossible pour le moment.', true);
  const lien = document.createElement('a'); lien.href = data.signedUrl; lien.download = b.dataset.pjNom; lien.target = '_blank'; lien.rel = 'noopener';
  document.body.appendChild(lien); lien.click(); lien.remove();
  toast('⬇ Téléchargement de « ' + b.dataset.pjNom + ' »…');
}, true);
function carteAnnonce(a, mienne = false, extra = {}) {
  const [ico, cat] = CATEGORIES_AFFAIRES[a.categorie] || ['💼', 'Annonce'];
  const photos = urlsAnnonce(a);
  const expire = a.date_limite && new Date(a.date_limite + 'T23:59:59') < new Date();
  return `<article class="carte annonce" data-annonce="${a.id}">
    <div class="annonce-cat">${ico} ${cat}${a.date_limite ? ` · <span class="${expire ? 'rouge' : ''}">${expire ? 'clôturée' : 'jusqu\'au ' + dateCourte(a.date_limite)}</span>` : ''}</div>
    ${photos.length ? `<img class="annonce-photo" src="${esc(photos[0])}" alt="" data-photos-annonce>${photos.length > 1 ? `<span class="nb-photos-annonce">📷 ${photos.length}</span>` : ''}` : ''}
    <h3 style="margin:8px 0 4px">${esc(a.titre)}</h3>
    <div class="doux petit">${[a.prix != null ? `<b class="prix-annonce">${a.devise === 'CDF' ? fc(a.prix) : montant(a.prix, a.devise)}</b>` : '', a.lieu ? '📍 ' + esc(a.lieu) : '', momentPrecis(a.publie_le || a.cree_le)].filter(Boolean).join(' · ')}</div>
    <p class="annonce-texte">${texteRiche(a.description)}</p>
    ${CAT_CANDIDATURE.includes(a.categorie) ? `<div class="pj-annonce" data-pj="${a.id}"></div>` : ''}
    ${mienne && a.masque ? '<div class="badge" style="margin-bottom:6px">🙈 Masquée · visible par vous seul</div>' : ''}
    ${mienne ? `${a.statut === 'en_attente' ? '<div class="badge en_attente">En attente de validation</div>' : a.statut === 'refuse' ? `<div class="badge refuse">Refusée${a.motif_refus ? ' : ' + esc(a.motif_refus) : ''}</div>` : '<div class="badge publie">Publiée</div>'}
      ${CAT_CANDIDATURE.includes(a.categorie) && a.statut === 'publie' ? `<a class="btn plein petit" style="margin-top:10px" href="#/candidatures/${a.id}">📨 ${extra.nbCand ? `${extra.nbCand} dossier${extra.nbCand > 1 ? 's' : ''} reçu${extra.nbCand > 1 ? 's' : ''}` : 'Aucun dossier reçu pour le moment'}</a>` : ''}
      <div class="boutons" style="margin-top:10px"><button class="btn secondaire petit" data-modif-annonce>✎ Modifier</button><button class="btn secondaire petit" data-masque-annonce>${a.masque ? '👁 Rendre visible' : '🙈 Masquer'}</button><button class="btn danger petit" data-suppr-annonce>🗑 Supprimer</button></div>`
      : a.auteur_id !== etat.session.user.id ? `${CAT_CANDIDATURE.includes(a.categorie) && !expire ? (extra.postule ? '<div class="annonce-action"><span class="badge publie">✓ Dossier envoyé</span> <a class="petit" href="#/candidatures">suivre</a></div>' : `<button class="btn plein annonce-action" data-postuler>📨 ${a.categorie === 'appel_offres' ? 'Soumissionner avec mon dossier' : 'Postuler avec mon dossier'}</button>`) : ''}<div class="annonce-pied"><button class="lien-bouton bouton-signaler" data-signaler-annonce="${a.id}" data-auteur="${a.auteur_id}" title="Signaler l'annonce" aria-label="Signaler">⚑</button>${avatar(a.profils?.nom_complet, a.profils?.photo_path, undefined, a.auteur_id)}<a href="#/membre/${a.auteur_id}" class="nom-auteur">${esc(a.profils?.nom_complet || 'Membre')}</a><a class="btn petit" href="#/messages/${a.auteur_id}/annonce/${a.id}">✉ Contacter</a></div>` : ''}
  </article>`;
}
// En-tête de l'espace Affaires : ＋ Publier · Mes annonces · Carnet de références
function boutonsAffaires(actif = '') {
  return `<div class="boutons boutons-affaires">
    <button class="btn petit" id="nouvelle-annonce">＋ Publier</button>
    <a class="btn ${actif === 'mes' ? '' : 'secondaire'} petit" href="#/affaires/mes">Mes annonces</a>
    <a class="btn ${actif === 'carnet' ? '' : 'secondaire'} petit" href="#/affaires/carnet">📒 Carnet de références</a></div>`;
}
async function vueAffaires(param) {
  if (param === 'mes') return vueMesAnnonces();
  if (param === 'carnet') return vueCarnet();
  chargement();
  const cat = CATEGORIES_AFFAIRES[param] ? param : 'tout';
  let q = sb.from('annonces').select('*, profils!auteur_id(nom_complet, photo_path)').eq('statut', 'publie').eq('masque', false);
  if (cat !== 'tout') q = q.eq('categorie', cat);
  const [{ data, error }, { data: mesCand }] = await Promise.all([q.order('publie_le', { ascending: false }).limit(200),
    sb.from('candidatures').select('annonce_id').eq('candidat_id', etat.session.user.id)]);
  if (error) throw error;
  const postule = new Set((mesCand || []).map((c) => c.annonce_id));
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const annonces = (data || []).filter((a) => !a.date_limite || a.date_limite >= aujourdhui);
  vue.innerHTML = `
    <div class="tete-affaires">
      <div><h1 style="margin:0">Affaires</h1><p class="doux" style="margin:4px 0 0">Les opportunités entre enfants de Dieu</p></div>
      ${boutonsAffaires()}
    </div>
    <div class="puces-filtre">
      <a href="#/affaires" class="${cat === 'tout' ? 'actif' : ''}">Tout</a>
      ${Object.entries(CATEGORIES_AFFAIRES).map(([k, [i, n]]) => `<a href="#/affaires/${k}" class="${cat === k ? 'actif' : ''}">${i} ${n}</a>`).join('')}
    </div>
    ${cat !== 'tout' ? `<p class="doux petit explication-cat">${CATEGORIES_AFFAIRES[cat][2]}</p>` : ''}
    <div class="recherche"><input id="cherche-annonce" type="search" placeholder="Rechercher une annonce, un lieu…"></div>
    <div id="liste-annonces" class="grille-annonces">${annonces.map((a) => carteAnnonce(a, false, { postule: postule.has(a.id) })).join('') || `<div class="vide" style="grid-column:1/-1"><span class="grand">💼</span>Aucune annonce ${cat === 'tout' ? '' : 'dans cette catégorie '}pour le moment.<br><span class="petit">Soyez le premier à publier !</span></div>`}</div>`;
  const puceActive = $('.puces-filtre a.actif'); if (puceActive) puceActive.parentElement.scrollLeft = puceActive.offsetLeft - 16;
  // Annonce visée par une notification : défilement et mise en évidence
  let cibleAnnonce = null;
  try { cibleAnnonce = sessionStorage.getItem('mw-annonce'); sessionStorage.removeItem('mw-annonce'); } catch (_) {}
  if (cibleAnnonce) {
    const carte = $(`[data-annonce="${cibleAnnonce}"]`);
    if (carte) centrerEcran(carte);
  }
  $('#nouvelle-annonce').onclick = () => formulaireAnnonce(null, cat !== 'tout' ? cat : null);
  $('#cherche-annonce').oninput = (e) => {
    const t = e.target.value.trim().toLowerCase();
    $$('#liste-annonces .annonce').forEach((c) => { c.style.display = !t || c.innerText.toLowerCase().includes(t) ? '' : 'none'; });
  };
  $('#liste-annonces').onclick = (e) => {
    if (e.target.closest('[data-postuler]')) return postuler(annonces.find((x) => x.id === e.target.closest('[data-annonce]').dataset.annonce));
    const img = e.target.closest('[data-photos-annonce]');
    if (img) { const a = annonces.find((x) => x.id === img.closest('[data-annonce]').dataset.annonce); visionneuse(urlsAnnonce(a), 0); }
  };
}

// ---------- Candidatures : envoyer son dossier en réponse à un appel d'offres / une offre d'emploi ----------
const STATUTS_CAND = { envoyee: ['Envoyé', 'en_attente'], vue: ['Vu par l\'annonceur', 'en_attente'], retenue: ['Retenu 🎉', 'publie'], non_retenue: ['Non retenu', 'refuse'] };
async function postuler(a) {
  if (!a) return;
  const uid = etat.session.user.id;
  const quoi = a.categorie === 'appel_offres' ? 'répondre à cet appel d\'offres' : 'postuler à cette offre d\'emploi';
  const { data: pp } = await sb.from('profils_pro').select('profil_id, titre, resume, cv_path').eq('profil_id', uid).maybeSingle();
  const rempli = pp && pp.titre?.trim() && (pp.resume?.trim() || pp.cv_path);   // métier + présentation ou CV joint
  if (!rempli) {
    ouvrirModale(`<h2 style="margin-top:0">📄 ${pp ? 'Complétez d\'abord votre dossier' : 'Créez d\'abord votre dossier'}</h2>
      <p>Pour ${quoi}, vous envoyez votre dossier professionnel. Il doit indiquer au moins <b>votre métier</b> et <b>une présentation</b> (ou un <b>CV joint</b>).${pp ? ' Votre dossier n\'est pas encore assez rempli.' : ' Vous n\'en avez pas encore.'}</p>
      <a class="btn plein" href="#/pro" data-fermer>${pp ? 'Compléter mon dossier' : 'Créer mon dossier'}</a>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Plus tard</button>`);
    return;
  }
  ouvrirModale(`<h2 style="margin-top:0">📨 Envoyer mon dossier</h2>
    <p class="doux petit">Pour « <b>${esc(a.titre)}</b> »${a.profils?.nom_complet ? ' · ' + esc(a.profils.nom_complet) : ''}. L'annonceur pourra consulter votre dossier complet (CV, expériences, photos) et vous écrire. Votre téléphone n'est pas affiché.</p>
    <label for="msg-cand">Message (facultatif)</label>
    <textarea id="msg-cand" rows="4" maxlength="1000" placeholder="${a.categorie === 'appel_offres' ? 'Ex. : Bonjour, nous pouvons réaliser ce travail. Notre proposition…' : 'Ex. : Bonjour, ce poste m\'intéresse. J\'ai déjà travaillé…'}"></textarea>
    <button class="btn plein" id="ok-cand" style="margin-top:10px">Envoyer mon dossier</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#ok-cand').onclick = async () => {
    const b = $('#ok-cand'); b.disabled = true;
    const { error } = await sb.from('candidatures').insert({ annonce_id: a.id, candidat_id: uid, message: $('#msg-cand').value.trim() || null });
    if (error) {
      b.disabled = false;
      if (error.code === '23505') { fermerModale(); return toast('Vous avez déjà envoyé votre dossier pour cette annonce.'); }
      return erreur(error);
    }
    fermerModale(); toast('✓ Dossier envoyé. Vous serez prévenu de la réponse.'); router();
  };
}
async function vueCandidatures(param) {
  chargement();
  const uid = etat.session.user.id;
  const { data, error } = await sb.from('candidatures').select('*, profils!candidat_id(nom_complet, photo_path), annonces(id, titre, categorie, auteur_id, date_limite, profils!auteur_id(nom_complet))').order('cree_le', { ascending: false });
  if (error) throw error;
  const recues = (data || []).filter((c) => c.annonces?.auteur_id === uid && (!param || c.annonce_id === param));
  const envoyees = (data || []).filter((c) => c.candidat_id === uid && !param);
  // L'annonceur ouvre la liste : les nouveaux dossiers passent en « vu »
  const nouvelles = recues.filter((c) => c.statut === 'envoyee').map((c) => c.id);
  if (nouvelles.length) sb.from('candidatures').update({ statut: 'vue' }).in('id', nouvelles).then(() => {});
  const groupes = {};
  recues.forEach((c) => { (groupes[c.annonce_id] ||= { a: c.annonces, l: [] }).l.push(c); });
  const badge = (st) => `<span class="badge ${STATUTS_CAND[st]?.[1] || ''}">${STATUTS_CAND[st]?.[0] || st}</span>`;
  vue.innerHTML = `<div id="page-cand">
    <div class="tete-affaires"><h1 style="margin:0">${param ? 'Dossiers reçus' : 'Mes candidatures'}</h1><div class="boutons"><a class="btn secondaire petit" href="#/affaires/mes">Mes annonces</a><a class="btn secondaire petit" href="#/affaires">Affaires</a></div></div>
    <h2>📥 Dossiers reçus</h2>
    ${Object.values(groupes).map(({ a, l }) => `<div class="carte">
      <div class="annonce-cat">${(CATEGORIES_AFFAIRES[a?.categorie] || ['💼'])[0]} ${esc(a?.titre || 'Annonce')}</div>
      ${l.map((c) => `<div class="ligne-cand" data-cand="${c.id}">
        ${avatar(c.profils?.nom_complet, c.profils?.photo_path)}
        <div class="cand-texte"><b>${esc(c.profils?.nom_complet || 'Membre')}</b> ${badge(c.statut === 'envoyee' ? 'vue' : c.statut)}<div class="doux petit">${momentPrecis(c.cree_le)}</div>
          ${c.message ? `<p class="petit" style="margin:6px 0 0">${texteRiche(c.message)}</p>` : ''}
          <div class="boutons" style="margin-top:8px"><a class="btn petit" href="#/cv/${c.candidat_id}">📄 Voir le dossier</a><a class="btn secondaire petit" href="#/messages/${c.candidat_id}/candidature/${c.annonce_id}">✉ Écrire</a>
            ${c.statut !== 'retenue' ? '<button class="btn secondaire petit" data-statut="retenue">✓ Retenir</button>' : ''}${c.statut !== 'non_retenue' ? '<button class="btn secondaire petit" data-statut="non_retenue">Non retenu</button>' : ''}</div>
        </div></div>`).join('')}
    </div>`).join('') || `<div class="vide"><span class="grand">📥</span>${param ? 'Aucun dossier reçu pour cette annonce pour le moment.' : 'Aucun dossier reçu. Publiez un appel d\'offres ou une offre d\'emploi dans l\'espace Affaires.'}</div>`}
    ${param ? '' : `<h2>📤 Dossiers envoyés</h2>
    ${envoyees.map((c) => `<div class="carte ligne-formule" data-cand="${c.id}">
      <div><b>${esc(c.annonces?.titre || 'Annonce supprimée')}</b><div class="doux petit">${(CATEGORIES_AFFAIRES[c.annonces?.categorie] || ['', ''])[1]}${c.annonces?.profils?.nom_complet ? ' · ' + esc(c.annonces.profils.nom_complet) : ''} · envoyé ${momentPrecis(c.cree_le)}</div></div>
      <div class="droite-formule">${badge(c.statut)}${['envoyee', 'vue'].includes(c.statut) ? '<button class="btn secondaire petit" data-retirer>Retirer</button>' : ''}</div>
    </div>`).join('') || '<div class="vide"><span class="grand">📤</span>Vous n\'avez pas encore envoyé votre dossier.<br><a class="btn petit" href="#/affaires/offre_emploi" style="margin-top:10px">Voir les offres d\'emploi</a></div>'}`}</div>`;
  $('#page-cand').onclick = async (e) => {
    const ligne = e.target.closest('[data-cand]'); if (!ligne) return;
    const st = e.target.closest('[data-statut]');
    if (st) {
      const { error: e2 } = await sb.from('candidatures').update({ statut: st.dataset.statut }).eq('id', ligne.dataset.cand);
      if (e2) return erreur(e2);
      toast(st.dataset.statut === 'retenue' ? '✓ Dossier retenu : le candidat est prévenu.' : 'Le candidat est prévenu.'); return vueCandidatures(param);
    }
    if (e.target.closest('[data-retirer]')) {
      const { error: e2 } = await sb.from('candidatures').delete().eq('id', ligne.dataset.cand);
      if (e2) return erreur(e2);
      toast('Candidature retirée.'); vueCandidatures(param);
    }
  };
}

// ---------- Don volontaire aux développeurs ----------
const MONTANTS_DON = { USD: [1, 5, 10, 20], CDF: [2000, 10000, 25000, 50000] };
async function vueSoutenir() {
  if (MODE_PLAY) { location.replace('#/profil'); return achatIndisponible(); }
  let devise = 'USD', valeur = 5;
  vue.innerHTML = `
    <div class="carte don-tete">
      <div class="don-coeur">💝</div>
      <h1 style="margin:4px 0">Soutenir les développeurs</h1>
      <p class="doux">MongongoWay est gratuite pour tous les croyants. Votre don, libre et volontaire, aide à payer l'hébergement, les serveurs et le développement de nouvelles fonctions.</p>
    </div>
    <div class="carte">
      <label>Monnaie</label>
      <div class="operateurs" style="grid-template-columns:1fr 1fr">
        <label><input type="radio" name="devise-don" value="USD" checked><span>Dollars ($)</span></label>
        <label><input type="radio" name="devise-don" value="CDF"><span>Francs congolais (FC)</span></label>
      </div>
      <label>Montant</label>
      <div class="operateurs" id="montants-don" style="grid-template-columns:repeat(4,1fr)"></div>
      <input id="don-libre" type="number" min="1" step="1" placeholder="Autre montant" style="margin-top:8px">
      <label for="don-mot">Un mot pour les développeurs (facultatif)</label>
      <input id="don-mot" maxlength="300" placeholder="Ex. Que Dieu bénisse votre travail !">
      <label>Payer avec</label>
      <div class="operateurs">
        <label><input type="radio" name="op" value="mpesa" checked><span>M-Pesa</span></label>
        <label><input type="radio" name="op" value="orange_money"><span>Orange Money</span></label>
        <label><input type="radio" name="op" value="airtel_money"><span>Airtel Money</span></label>
      </div>
      <label for="tel-don-dev">Numéro Mobile Money</label>
      <input id="tel-don-dev" type="tel" inputmode="tel" value="${esc((etat.profil?.telephone || '').startsWith('+243') ? etat.profil.telephone.replace('+243', '0') : '')}" placeholder="Ex. 0812345678">
      ${NOTE_PAIEMENT}
      <button class="btn plein" id="envoyer-don-dev">Faire un don</button>
    </div>
    <p class="doux petit" style="text-align:center">Le don est entièrement libre : l'application reste gratuite pour tous, que vous donniez ou non. Merci ! 🙏</p>`;
  const dessinerMontants = () => {
    $('#montants-don').innerHTML = MONTANTS_DON[devise].map((v) => `<label><input type="radio" name="mt-don" value="${v}" ${v === valeur ? 'checked' : ''}><span>${montant(v, devise).replace(',00', '')}</span></label>`).join('');
    $$('input[name=mt-don]').forEach((r) => r.onchange = () => { $('#don-libre').value = ''; maj(); });
  };
  const maj = () => {
    const libre = Number($('#don-libre').value);
    valeur = libre > 0 ? libre : Number($('input[name=mt-don]:checked')?.value || 0);
    $('#envoyer-don-dev').textContent = valeur > 0 ? `Faire un don de ${montant(valeur, devise).replace(',00', '')}` : 'Faire un don';
  };
  $$('input[name=devise-don]').forEach((r) => r.onchange = () => { devise = r.value; valeur = MONTANTS_DON[devise][1]; $('#don-libre').value = ''; $('#don-libre').placeholder = devise === 'USD' ? 'Autre montant (1 $ minimum)' : 'Autre montant (1 000 FC minimum)'; dessinerMontants(); maj(); });
  $('#don-libre').placeholder = 'Autre montant (1 $ minimum)';
  $('#don-libre').oninput = () => { if ($('#don-libre').value) $$('input[name=mt-don]').forEach((r) => r.checked = false); maj(); };
  dessinerMontants(); maj();
  $('#envoyer-don-dev').onclick = async () => {
    const mini = devise === 'USD' ? 1 : 1000;
    if (!(valeur >= mini)) return toast(`Le don minimum est de ${montant(mini, devise).replace(',00', '')}.`, true);
    const ok = await demanderPaiement({ p_type: 'don', p_montant: valeur, p_formule: devise, p_message: $('#don-mot').value.trim() || null }, $('#envoyer-don-dev'), '#tel-don-dev');
    if (ok) vue.innerHTML = `<div class="carte don-tete"><div class="don-coeur">🙏</div><h1 style="margin:4px 0">Merci pour votre don !</h1>
      <p class="doux">Votre demande de don de <b>${montant(valeur, devise).replace(',00', '')}</b> est envoyée. L'administrateur vous appellera au numéro indiqué pour l'encaisser par Mobile Money. Que Dieu vous bénisse !</p>
      <div class="boutons" style="justify-content:center"><a class="btn petit" href="#/paiements">Suivre ma demande</a><a class="btn secondaire petit" href="#/accueil">Accueil</a></div></div>`;
  };
}

// ---------- Carnet de références : trouver un professionnel par activité et par lieu ----------
const PROVINCES_RDC = ['Kinshasa', 'Kongo-Central', 'Kwango', 'Kwilu', 'Mai-Ndombe', 'Kasaï', 'Kasaï-Central', 'Kasaï-Oriental', 'Lomami', 'Sankuru',
  'Maniema', 'Sud-Kivu', 'Nord-Kivu', 'Ituri', 'Haut-Uele', 'Bas-Uele', 'Tshopo', 'Mongala', 'Nord-Ubangi', 'Sud-Ubangi', 'Équateur', 'Tshuapa',
  'Tanganyika', 'Haut-Lomami', 'Lualaba', 'Haut-Katanga'];
const COMMUNES_KINSHASA = ['Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu', 'Kimbanseke', 'Kinshasa', 'Kintambo', 'Kisenso', 'Lemba', 'Limete',
  'Lingwala', 'Makala', 'Maluku', 'Masina', 'Matete', 'Mont-Ngafula', 'Ndjili', 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', 'Nsele', 'Selembao'];
const lieuActivite = (a) => [a.quartier, a.commune, a.province].filter(Boolean).map(esc).join(', ');
async function vueCarnet() {
  chargement();
  const { data: sugg } = await sb.rpc('activites_du_carnet');
  const memo = vueCarnet.memo || { act: '', province: '', lieu: '' };
  vue.innerHTML = `
    <div class="tete-affaires">
      <div><h1 style="margin:0">Affaires</h1><p class="doux" style="margin:4px 0 0">Les opportunités entre enfants de Dieu</p></div>
      ${boutonsAffaires('carnet')}
    </div>
    <div class="puces-filtre">
      <a href="#/affaires">Tout</a>
      ${Object.entries(CATEGORIES_AFFAIRES).map(([k, [i, n]]) => `<a href="#/affaires/${k}">${i} ${n}</a>`).join('')}
    </div>
    <p class="doux petit explication-cat">Trouvez un professionnel parmi les croyants (couturier, maçon, comptable, coiffeuse…) près de chez vous. Une faute de frappe n'empêche pas de trouver. <a href="#/pro">Figurer dans le carnet ›</a></p>
    <form id="form-carnet" class="carte filtres-carnet" autocomplete="off">
      <label for="c-act">Activité ou métier</label>
      <input id="c-act" type="search" list="liste-act" maxlength="80" placeholder="Ex. : couturier, maçon, coiffeuse…" value="${esc(memo.act)}">
      <datalist id="liste-act">${(sugg || []).map((x) => `<option value="${esc(x.activite)}">`).join('')}</datalist>
      <div class="deux-col">
        <div><label for="c-province">Province</label><select id="c-province"><option value="">Toutes</option>${PROVINCES_RDC.map((p) => `<option ${p === memo.province ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div><label for="c-lieu">Commune ou quartier</label><input id="c-lieu" type="search" list="liste-communes" maxlength="80" placeholder="Ex. : Ngaliema, Kinsuka" value="${esc(memo.lieu)}"></div>
      </div>
      <datalist id="liste-communes">${COMMUNES_KINSHASA.map((c) => `<option value="${c}">`).join('')}</datalist>
      <button class="btn plein" type="submit" style="margin-top:12px">🔎 Rechercher</button>
    </form>
    <p class="compteur-carnet" id="compteur-carnet"><b>0</b> résultat</p>
    ${(sugg || []).length ? `<div class="puces suggestions-carnet">${sugg.slice(0, 12).map((x) => `<button type="button" class="puce" data-sugg="${esc(x.activite)}">${esc(x.activite)} <small>${x.nb}</small></button>`).join('')}</div>` : ''}
    <div id="res-carnet" class="grille-annonces"></div>`;
  const chercher = async () => {
    const act = $('#c-act').value.trim(), province = $('#c-province').value, lieu = $('#c-lieu').value.trim();
    vueCarnet.memo = { act, province, lieu };
    const zone = $('#res-carnet'); if (!zone) return;
    const compteur = (n) => { const c = $('#compteur-carnet'); if (c) c.innerHTML = `<b>${n}</b> résultat${n > 1 ? 's' : ''}${act || province || lieu ? ` · ${[act && `« ${esc(act)} »`, province && esc(province), lieu && esc(lieu)].filter(Boolean).join(' · ')}` : ''}`; };
    // Rien de rempli : 0 résultat, la sélection commence dès qu'une case est remplie
    if (!act && !province && !lieu) {
      compteur(0);
      zone.innerHTML = '<div class="vide" style="grid-column:1/-1"><span class="grand">📒</span>Tapez une activité ou un métier (ex. « artiste »),<br>puis choisissez la province et la commune pour affiner.</div>';
      return;
    }
    const numero = (vueCarnet.n = (vueCarnet.n || 0) + 1);
    zone.innerHTML = '<div class="chargement" style="grid-column:1/-1">Recherche…</div>';
    const { data, error } = await sb.rpc('chercher_carnet', { p_activite: act || null, p_lieu: lieu || null, p_province: province || null });
    if (!$('#res-carnet') || numero !== vueCarnet.n) return;   // une recherche plus récente a été lancée
    if (error) { zone.innerHTML = ''; return erreur(error); }
    compteur((data || []).length);
    const uid = etat.session.user.id;
    zone.innerHTML = (data || []).map((r) => `<article class="carte annonce carnet-fiche">
      <div class="annonce-pied" style="border:0;padding:0;margin:0">${avatar(r.nom_complet, r.photo_path, undefined, r.profil_id)}<div style="flex:1;min-width:0"><b>${esc(r.nom_complet || 'Membre')}</b>${r.titre ? `<div class="doux petit">${esc(r.titre)}</div>` : ''}</div></div>
      <h3 style="margin:10px 0 2px">${esc(r.activite)}</h3>
      ${r.details ? `<p class="annonce-texte" style="margin:0 0 4px">${esc(r.details)}</p>` : ''}
      <div class="doux petit">📍 ${lieuActivite(r)}</div>
      ${miniPhotos(r.photos)}
      ${r.dossier_visible ? `<div class="parcours-carnet" data-cv="${r.profil_id}"></div>` : ''}
      <div class="boutons" style="margin-top:10px">${r.profil_id === uid ? '<span class="badge publie">C\'est vous</span>' : `<a class="btn petit" href="#/messages/${r.profil_id}/carnet/${r.activite_id}">✉ Contacter</a>${r.dossier_visible ? `<a class="btn secondaire petit" href="#/cv/${r.profil_id}">📄 Dossier</a>` : ''}`}</div>
    </article>`).join('') || `<div class="vide" style="grid-column:1/-1"><span class="grand">📒</span>${act || lieu || province ? `Aucun résultat${act ? ` pour « ${esc(act)} »` : ''}${lieu ? ` à ${esc(lieu)}` : ''}${province ? ` (${esc(province)})` : ''}.<br><span class="petit">Essayez un mot proche, ou élargissez le lieu.</span>` : 'Le carnet est encore vide.'}<br><a class="btn petit" href="#/pro" style="margin-top:12px">Ajouter mes activités</a></div>`;
    parcoursCarnet([...new Set((data || []).filter((r) => r.dossier_visible).map((r) => r.profil_id))], numero);
  };
  // Parcours professionnel (expériences et formation du CV) dans chaque fiche, quand le dossier est visible
  const parcoursCarnet = async (ids, numero) => {
    if (!ids.length) return;
    const [{ data: exp }, { data: form }] = await Promise.all([
      sb.from('experiences').select('profil_id, poste, employeur, ville, debut, fin, en_cours').in('profil_id', ids).order('debut', { ascending: false }),
      sb.from('formations').select('profil_id, genre, intitule, etablissement, annee').in('profil_id', ids).order('annee', { ascending: false })]);
    if (numero !== vueCarnet.n) return;
    const annee = (d) => (d ? String(d).slice(0, 4) : '');
    ids.forEach((id) => {
      const e = (exp || []).filter((x) => x.profil_id === id), f = (form || []).filter((x) => x.profil_id === id);
      const html = (e.length ? `<div class="pc-titre">💼 Parcours professionnel</div>${e.slice(0, 3).map((x) => `<div class="pc-ligne"><b>${esc(x.poste || '')}</b>${x.employeur ? ` · ${esc(x.employeur)}` : ''}<span class="doux"> (${annee(x.debut) || '?'}–${x.en_cours || !x.fin ? 'aujourd\'hui' : annee(x.fin)})</span></div>`).join('')}${e.length > 3 ? `<div class="doux petit">+ ${e.length - 3} autre${e.length - 3 > 1 ? 's' : ''} expérience${e.length - 3 > 1 ? 's' : ''}</div>` : ''}` : '')
        + (f.length ? `<div class="pc-titre">🎓 Formation</div>${f.slice(0, 2).map((x) => `<div class="pc-ligne"><b>${esc(x.intitule || '')}</b>${x.etablissement ? ` · ${esc(x.etablissement)}` : ''}${x.annee ? `<span class="doux"> (${esc(String(x.annee))})</span>` : ''}</div>`).join('')}` : '');
      $$(`[data-cv="${id}"]`).forEach((z) => { z.innerHTML = html; z.classList.toggle('cache', !html); });
    });
  };
  const actif = $('.puces-filtre a.actif'); if (actif) actif.parentElement.scrollLeft = actif.offsetLeft - 16;
  $('#nouvelle-annonce').onclick = () => formulaireAnnonce();
  $('#form-carnet').onsubmit = (e) => { e.preventDefault(); chercher(); };
  $('#c-province').onchange = chercher;
  $$('[data-sugg]').forEach((b) => b.onclick = () => { $('#c-act').value = b.dataset.sugg; chercher(); });
  $('#c-act').oninput = $('#c-lieu').oninput = () => { clearTimeout(vueCarnet.t); vueCarnet.t = setTimeout(chercher, 300); };
  chercher();
}
async function vueMesAnnonces() {
  chargement();
  const { data, error } = await sb.from('annonces').select('*, candidatures(count)').eq('auteur_id', etat.session.user.id).order('cree_le', { ascending: false });
  if (error) throw error;
  vue.innerHTML = `
    <div class="tete-affaires"><div><h1 style="margin:0">Mes annonces</h1><p class="doux" style="margin:4px 0 0"><a href="#/affaires">← Toutes les annonces</a></p></div>${boutonsAffaires('mes')}</div>
    <div id="liste-annonces" class="grille-annonces">${(data || []).map((a) => carteAnnonce(a, true, { nbCand: a.candidatures?.[0]?.count || 0 })).join('') || '<div class="vide" style="grid-column:1/-1"><span class="grand">💼</span>Vous n\'avez pas encore publié d\'annonce.</div>'}</div>`;
  $('#nouvelle-annonce').onclick = () => formulaireAnnonce();
  $('#liste-annonces').onclick = async (e) => {
    const carte = e.target.closest('[data-annonce]'); if (!carte) return;
    const a = data.find((x) => x.id === carte.dataset.annonce);
    if (e.target.closest('[data-modif-annonce]')) return formulaireAnnonce(a);
    if (e.target.closest('[data-masque-annonce]')) {
      const { error: em } = await sb.rpc('changer_visibilite_annonce', { p_id: a.id, p_masque: !a.masque });
      if (em) return erreur(em);
      toast(a.masque ? '👁 Annonce de nouveau visible par tous.' : '🙈 Annonce masquée : vous seul la voyez.'); return vueMesAnnonces();
    }
    if (e.target.closest('[data-suppr-annonce]')) {
      ouvrirModale(`<h2 style="margin-top:0">Supprimer cette annonce ?</h2><p class="doux">« ${esc(a.titre)} » sera définitivement supprimée.</p>
        <button class="btn danger plein" id="ok-suppr-annonce">Supprimer</button><button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
      $('#ok-suppr-annonce').onclick = async () => {
        const { error: e2 } = await sb.from('annonces').delete().eq('id', a.id);
        if (e2) return erreur(e2);
        if (a.images?.length) sb.storage.from('publications').remove(a.images);
        fermerModale(); toast('Annonce supprimée.'); vueMesAnnonces();
      };
    }
  };
}
function formulaireAnnonce(a = null, categorie = null) {
  const cat = a?.categorie || categorie || 'ventes_achats';
  ouvrirModale(`
    <h2 style="margin-top:0">${a ? 'Modifier l\'annonce' : 'Publier une annonce'}</h2>
    <label>Catégorie</label>
    <select id="an-cat">${Object.entries(CATEGORIES_AFFAIRES).map(([k, [i, n]]) => `<option value="${k}" ${k === cat ? 'selected' : ''}>${i} ${n}</option>`).join('')}</select>
    <p class="doux petit" id="an-cat-aide" style="margin-top:6px"></p>
    <label for="an-titre">Titre</label>
    <input id="an-titre" maxlength="150" value="${esc(a?.titre || '')}" placeholder="Ex. : Recherche comptable · Vente de terrain à Kinsuka">
    <label for="an-desc">Description</label>
    <textarea id="an-desc" maxlength="3000" rows="5" placeholder="Détails, conditions, profil recherché, état du produit…">${esc(a?.description || '')}</textarea>
    <div class="deux-col">
      <div><label for="an-prix" id="an-prix-lbl">Prix / budget (facultatif)</label><input id="an-prix" type="number" min="0" step="1" value="${a?.prix ?? ''}"></div>
      <div><label for="an-devise">Devise</label><select id="an-devise"><option value="CDF" ${a?.devise !== 'USD' ? 'selected' : ''}>FC</option><option value="USD" ${a?.devise === 'USD' ? 'selected' : ''}>USD</option></select></div>
    </div>
    <div class="deux-col">
      <div><label for="an-lieu">Lieu (facultatif)</label><input id="an-lieu" maxlength="150" value="${esc(a?.lieu || '')}" placeholder="Ex. : Ngaliema, Kinshasa"></div>
      <div><label for="an-limite" id="an-limite-lbl">Date limite (facultatif)</label><input id="an-limite" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${esc(a?.date_limite || '')}"></div>
    </div>
    <div id="an-pj-zone">
      <label>📎 Documents joints (facultatif)</label>
      <p class="doux petit" style="margin:0 0 6px">Cahier des charges, fiche de poste, formulaire… · ${PJ_MAX} fichiers max., ${PJ_MO} Mo chacun · PDF, Word, Excel, PowerPoint, images.</p>
      <label class="lien-photo" style="display:inline-block;margin:0">📎 Joindre un fichier<input type="file" id="an-pj" accept="${PJ_TYPES}" multiple class="cache"></label>
      <div id="an-pj-liste" class="pj-liste"></div>
    </div>
    ${a ? '' : `<label>Photos (6 max., facultatif)</label>
    <label class="lien-photo" style="display:inline-block;margin:0">📷 Choisir des photos<input type="file" id="an-photos" accept="image/*" multiple class="cache"></label>
    <div id="an-apercu" class="apercu-photos"></div>`}
    <p class="doux petit">On vous contacte par la messagerie de MongongoWay : votre numéro n'est jamais affiché.${estAdmin() ? '' : ' Votre annonce est publiée après validation par l\'administrateur.'}</p>
    <button class="btn plein" id="ok-annonce">${a ? 'Enregistrer' : estAdmin() ? 'Publier' : 'Envoyer pour validation'}</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  const aideCat = () => {
    const k = $('#an-cat').value, ex = EXEMPLES_AFFAIRES[k] || {};
    $('#an-cat-aide').textContent = CATEGORIES_AFFAIRES[k]?.[2] || '';
    $('#an-titre').placeholder = ex.titre || ''; $('#an-desc').placeholder = ex.desc || '';
    $('#an-lieu').placeholder = ex.lieu || ''; $('#an-prix-lbl').textContent = ex.prix || 'Prix (facultatif)'; $('#an-limite-lbl').textContent = ex.limite || 'Date limite (facultatif)';
  };
  // Pièces jointes : seulement pour les appels d'offres et les offres d'emploi
  let pjExistants = [], pjRetires = [], pjNouveaux = [];
  const dessinerPJ = () => {
    $('#an-pj-liste').innerHTML = [...pjExistants.filter((f) => !pjRetires.includes(f.id)).map((f) => `<div class="pj-ligne">📎 <span>${esc(f.nom)}</span><small>${tailleLisible(f.taille)}</small><button type="button" class="lien-bouton" data-retirer-pj="${f.id}">✕</button></div>`),
      ...pjNouveaux.map((f, i) => `<div class="pj-ligne nouveau">📎 <span>${esc(f.name)}</span><small>${tailleLisible(f.size)}</small><button type="button" class="lien-bouton" data-retirer-nouveau="${i}">✕</button></div>`)].join('');
  };
  const aidePJ = () => $('#an-pj-zone').classList.toggle('cache', !CAT_CANDIDATURE.includes($('#an-cat').value));
  if (a) sb.from('annonce_fichiers').select('*').eq('annonce_id', a.id).order('cree_le').then(({ data }) => { pjExistants = data || []; dessinerPJ(); });
  $('#an-pj').onchange = (e) => {
    for (const f of e.target.files) {
      if (f.size > PJ_MO * 1048576) { toast(`« ${f.name} » dépasse ${PJ_MO} Mo.`, true); continue; }
      if (!TYPES_PJ_OK.has(typePJ(f))) { toast(`« ${f.name} » : type de fichier non accepté (PDF, Word, Excel, PowerPoint, texte, image ou ZIP).`, true); continue; }
      if (pjExistants.length - pjRetires.length + pjNouveaux.length >= PJ_MAX) { toast(`${PJ_MAX} fichiers maximum.`, true); break; }
      pjNouveaux.push(f);
    }
    e.target.value = ''; dessinerPJ();
  };
  $('#an-pj-liste').onclick = (e) => {
    const r = e.target.closest('[data-retirer-pj]'), n = e.target.closest('[data-retirer-nouveau]');
    if (r) pjRetires.push(r.dataset.retirerPj); if (n) pjNouveaux.splice(Number(n.dataset.retirerNouveau), 1);
    if (r || n) dessinerPJ();
  };
  $('#an-cat').onchange = () => { aideCat(); aidePJ(); }; aideCat(); aidePJ();
  const photos = a ? null : selecteurPhotos($('#an-photos'), $('#an-apercu'));
  $('#ok-annonce').onclick = async () => {
    const titre = $('#an-titre').value.trim(), description = $('#an-desc').value.trim();
    if (titre.length < 3) return toast('Donnez un titre à votre annonce.', true);
    if (!description) return toast('Ajoutez une description.', true);
    const fichiers = photos ? photos.fichiers().slice(0, 6) : [];
    const b = $('#ok-annonce'); b.disabled = true;
    let images = [];
    try {
      if (fichiers.length) images = await televerserPhotos(fichiers, b, 'annonce-');
      const donnees = {
        categorie: $('#an-cat').value, titre, description,
        prix: $('#an-prix').value === '' ? null : Number($('#an-prix').value), devise: $('#an-devise').value,
        lieu: $('#an-lieu').value.trim() || null, date_limite: $('#an-limite').value || null
      };
      let annonceId = a?.id;
      if (a) { const { error } = await sb.from('annonces').update(donnees).eq('id', a.id); if (error) throw error; }
      else { const { data: cree, error } = await sb.from('annonces').insert({ ...donnees, auteur_id: etat.session.user.id, images }).select('id').single(); if (error) throw error; annonceId = cree.id; }
      // Pièces jointes
      if (CAT_CANDIDATURE.includes(donnees.categorie)) {
        const aRetirer = pjExistants.filter((f) => pjRetires.includes(f.id));
        if (aRetirer.length) { await sb.from('annonce_fichiers').delete().in('id', aRetirer.map((f) => f.id)); sb.storage.from('annonces-fichiers').remove(aRetirer.map((f) => f.chemin)); }
        for (let i = 0; i < pjNouveaux.length; i++) {
          const f = pjNouveaux[i];
          b.textContent = `Envoi du fichier ${i + 1}/${pjNouveaux.length}…`;
          const chemin = `${etat.session.user.id}/${annonceId}/${Date.now()}-${nomFichierSur(f.name)}`;
          const up = await sb.storage.from('annonces-fichiers').upload(chemin, f, { contentType: typePJ(f) || 'application/octet-stream' });
          if (up.error) { toast(`« ${f.name} » n'a pas pu être envoyé.`, true); continue; }
          const { error: e5 } = await sb.from('annonce_fichiers').insert({ annonce_id: annonceId, chemin, nom: f.name.slice(0, 200), taille: f.size, type_mime: f.type || null });
          if (e5) { sb.storage.from('annonces-fichiers').remove([chemin]); toast(`« ${f.name} » n'a pas pu être joint.`, true); }
        }
      }
      fermerModale();
      toast(estAdmin() ? '✓ Annonce publiée.' : '✓ Annonce envoyée : elle sera publiée après validation.');
      location.hash === '#/affaires/mes' ? vueMesAnnonces() : (location.hash = '#/affaires/mes');
    } catch (err) {
      if (images.length) sb.storage.from('publications').remove(images);
      b.disabled = false; b.textContent = a ? 'Enregistrer' : 'Envoyer pour validation';
      erreur(err);
    }
  };
}

// ---------- Photo de profil ----------
// Recadrage : on déplace la photo du doigt et on zoome pour bien centrer le visage dans le rond.
// Renvoie une image carrée 600×600 (JPEG), ou null si on annule.
function recadrerPhoto(source) {
  return new Promise((ok) => {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onerror = () => { toast('Impossible d\'ouvrir cette photo.', true); ok(null); };
    img.onload = () => {
      const T = 280;                        // taille du cadre à l'écran
      const base = T / Math.min(img.naturalWidth, img.naturalHeight);
      let zoom = 1, x = 0, y = 0;            // décalage du centre de la photo, en pixels écran
      ouvrirModale(`<h2 style="margin-top:0">🎯 Centrez votre photo</h2>
        <p class="doux petit" style="margin:0 0 10px">Faites glisser la photo pour placer votre visage dans le rond, et zoomez si besoin.</p>
        <div class="recadre" id="recadre" style="width:${T}px;height:${T}px"><img id="recadre-img" src="${url}" alt="" draggable="false"><div class="recadre-rond"></div></div>
        <label class="petit" style="display:block;margin-top:10px">🔍 Zoom<input type="range" id="recadre-zoom" min="1" max="4" step="0.01" value="1" style="width:100%"></label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">
          <button class="btn secondaire" id="recadre-annuler">Annuler</button><button class="btn" id="recadre-ok">✓ Valider</button></div>`);
      const im = $('#recadre-img'), cadre = $('#recadre');
      const borner = () => {
        const w = img.naturalWidth * base * zoom, h = img.naturalHeight * base * zoom;
        x = Math.max(-(w - T) / 2, Math.min((w - T) / 2, x)); y = Math.max(-(h - T) / 2, Math.min((h - T) / 2, y));
      };
      const dessiner = () => {
        borner();
        const w = img.naturalWidth * base * zoom, h = img.naturalHeight * base * zoom;
        im.style.width = w + 'px'; im.style.height = h + 'px';
        im.style.left = (T - w) / 2 + x + 'px'; im.style.top = (T - h) / 2 + y + 'px';
      };
      dessiner();
      let prise = null;
      cadre.onpointerdown = (e) => { prise = { px: e.clientX, py: e.clientY, x, y }; cadre.setPointerCapture(e.pointerId); };
      cadre.onpointermove = (e) => { if (!prise) return; x = prise.x + e.clientX - prise.px; y = prise.y + e.clientY - prise.py; dessiner(); };
      cadre.onpointerup = cadre.onpointercancel = () => { prise = null; };
      $('#recadre-zoom').oninput = (e) => { const z = Number(e.target.value); x *= z / zoom; y *= z / zoom; zoom = z; dessiner(); };
      const finir = (r) => { if (typeof source !== 'string') URL.revokeObjectURL(url); fermerModale(); ok(r); };
      $('#recadre-annuler').onclick = () => finir(null);
      $('#recadre-ok').onclick = () => {
        const S = 600, echelle = base * zoom;             // pixels écran par pixel de photo
        const w = img.naturalWidth * echelle, h = img.naturalHeight * echelle;
        const sx = ((w - T) / 2 - x) / echelle, sy = ((h - T) / 2 - y) / echelle, cote = T / echelle;
        const c = document.createElement('canvas'); c.width = S; c.height = S;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, sx, sy, cote, cote, 0, 0, S, S);
        try { c.toBlob((b) => finir(b ? new File([b], 'photo.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9); }
        catch (_) { toast('Recadrage impossible sur cet appareil.', true); finir(null); }
      };
    };
    img.src = url;
  });
}
async function changerPhotoProfil(f, dejaRecadree = false) {
  if (!dejaRecadree) { f = await recadrerPhoto(f); if (!f) return false; }
  const prete = await preparerPhoto(f);
  const fichier = prete.fichier || prete;
  const uid = etat.session.user.id;
  const chemin = `${uid}/${Date.now()}.jpg`;
  toast('Envoi de la photo…');
  const up = await sb.storage.from('avatars').upload(chemin, fichier, { contentType: fichier.type || 'image/jpeg' });
  if (up.error) throw up.error;
  const ancienne = etat.profil?.photo_path;
  const { error } = await sb.from('profils').update({ photo_path: chemin }).eq('id', uid);
  if (error) { sb.storage.from('avatars').remove([chemin]); throw error; }
  if (ancienne) sb.storage.from('avatars').remove([ancienne]);
  etat.profil.photo_path = chemin;
  toast('✓ Photo de profil mise à jour.');
  return true;
}

// ---------- Date de naissance et anniversaires ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateNaissanceTexte(n) {
  const [a, m, j] = n.date_naissance.split('-').map(Number);
  const base = `${j} ${MOIS[m - 1]} ${a}`;
  return n.affichage === 'masque' ? base + ' · masquée' : n.affichage === 'sans_annee' ? base + ' · sans l\'année' : base;
}
function formulaireNaissance(n, apres, premiereFois = false) {
  ouvrirModale(`
    <h2 style="margin-top:0">🎂 Ma date de naissance</h2>
    ${premiereFois ? '<p class="doux petit">Renseignez-la pour que les croyants puissent vous souhaiter votre anniversaire.</p>' : ''}
    <label for="date-naiss">Date de naissance</label>
    <input id="date-naiss" type="date" max="${new Date().toISOString().slice(0, 10)}" min="1900-01-01" value="${esc(n?.date_naissance || '')}">
    <label>Le jour de mon anniversaire</label>
    <div class="choix-categories">
      <label><input type="radio" name="aff-naiss" value="avec_annee" ${!n || n.affichage === 'avec_annee' ? 'checked' : ''}><span><b>L'annoncer avec mon âge</b></span></label>
      <label><input type="radio" name="aff-naiss" value="sans_annee" ${n?.affichage === 'sans_annee' ? 'checked' : ''}><span><b>L'annoncer sans mon âge</b></span></label>
      <label><input type="radio" name="aff-naiss" value="masque" ${n?.affichage === 'masque' ? 'checked' : ''}><span><b>Ne pas l'annoncer</b> <span>date masquée</span></span></label>
    </div>
    <p class="doux petit">Votre date de naissance n'est jamais affichée à personne : seul l'anniversaire est annoncé, selon votre choix.</p>
    <button class="btn plein" id="ok-naiss">Enregistrer</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>${premiereFois ? 'Plus tard' : 'Annuler'}</button>`);
  $('#ok-naiss').onclick = async () => {
    const d = $('#date-naiss').value;
    if (!d) return toast('Choisissez votre date de naissance.', true);
    const { error } = await sb.from('naissances').upsert({ profil_id: etat.session.user.id, date_naissance: d, affichage: $('input[name=aff-naiss]:checked').value, mis_a_jour_le: new Date().toISOString() });
    if (error) return erreur(error);
    fermerModale(); toast('✓ Date de naissance enregistrée.'); apres?.();
  };
}
// À l'ouverture : demander la date de naissance si elle manque (une fois par jour au plus)
async function proposerDateNaissance(essai = 0) {
  try {
    const cle = 'mw-naiss-' + new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(cle)) return;
    // Une autre fenêtre est ouverte (rappel d'événement…) : on réessaie un peu plus tard
    if (!$('#modale').classList.contains('cache')) { if (essai < 12) setTimeout(() => proposerDateNaissance(essai + 1), 5000); return; }
    const { data } = await sb.from('naissances').select('profil_id').eq('profil_id', etat.session.user.id).maybeSingle();
    if (data) return;
    localStorage.setItem(cle, '1');
    formulaireNaissance(null, null, true);
  } catch (_) {}
}
// ---------- Pays et ville (visibles seulement par le membre et l'administrateur) ----------
const PAYS = ['RD Congo', 'Congo-Brazzaville', 'Angola', 'Burundi', 'Rwanda', 'Ouganda', 'Tanzanie', 'Zambie', 'Kenya', 'Cameroun', 'Gabon', 'Centrafrique', 'Tchad', "Côte d'Ivoire", 'Sénégal', 'Mali', 'Burkina Faso', 'Guinée', 'Bénin', 'Togo', 'Niger', 'Nigeria', 'Ghana', 'Afrique du Sud', 'Maroc', 'Algérie', 'Tunisie', 'Égypte', 'Madagascar', 'France', 'Belgique', 'Suisse', 'Luxembourg', 'Allemagne', 'Royaume-Uni', 'Irlande', 'Pays-Bas', 'Espagne', 'Portugal', 'Italie', 'Suède', 'Norvège', 'Canada', 'États-Unis', 'Brésil', 'Chine', 'Inde', 'Émirats arabes unis', 'Israël', 'Australie'];
function formulaireLocalisation(l, apres, obligatoire = false) {
  ouvrirModale(`
    <h2 style="margin-top:0">📍 Où habitez-vous ?</h2>
    <p class="doux petit">${obligatoire ? 'Pour continuer, indiquez votre pays et votre ville. ' : ''}Ces informations ne sont <b>jamais montrées aux autres membres</b> : seule l'administration de MongongoWay les voit.</p>
    <label for="lieu-pays">Pays *</label>
    <input id="lieu-pays" list="liste-pays" maxlength="80" placeholder="Ex. : RD Congo" value="${esc(l?.pays || '')}" autocomplete="country-name">
    <datalist id="liste-pays">${PAYS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    <label for="lieu-ville">Ville *</label>
    <input id="lieu-ville" maxlength="80" placeholder="Ex. : Kinshasa" value="${esc(l?.ville || '')}" autocomplete="address-level2">
    <button class="btn plein" id="ok-lieu" style="margin-top:14px">Enregistrer</button>
    ${obligatoire ? '' : '<button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>'}`);
  $('#modale').classList.toggle('obligatoire', obligatoire);
  $('#ok-lieu').onclick = async () => {
    const pays = $('#lieu-pays').value.trim(), ville = $('#lieu-ville').value.trim();
    if (pays.length < 2) return toast('Indiquez votre pays.', true);
    if (!ville) return toast('Indiquez votre ville.', true);
    const b = $('#ok-lieu'); b.disabled = true;
    const { error } = await sb.from('localisations').upsert({ profil_id: etat.session.user.id, pays, ville, mis_a_jour_le: new Date().toISOString() });
    b.disabled = false;
    if (error) return erreur(error);
    fermerModale(); toast('✓ Pays et ville enregistrés.'); apres?.();
  };
}
// À l'ouverture : tant que le pays et la ville manquent, on les demande (obligatoire)
async function proposerLocalisation(essai = 0) {
  try {
    if (!etat.session) return;
    if (!$('#modale').classList.contains('cache')) { if (essai < 24) setTimeout(() => proposerLocalisation(essai + 1), 5000); return; }
    const { data } = await sb.from('localisations').select('profil_id').eq('profil_id', etat.session.user.id).maybeSingle();
    let attente = null; try { attente = JSON.parse(localStorage.getItem('mw-lieu-attente') || 'null'); } catch (_) {}
    if (data) { localStorage.removeItem('mw-lieu-attente'); return; }
    if (attente?.pays && attente?.ville) {   // saisis à l'inscription
      const { error } = await sb.from('localisations').upsert({ profil_id: etat.session.user.id, pays: attente.pays, ville: attente.ville });
      if (!error) { localStorage.removeItem('mw-lieu-attente'); return; }
    }
    formulaireLocalisation(attente, null, true);
  } catch (_) {}
}
// Bandeau « anniversaire du jour » sur l'Accueil
async function bandeauAnniversaires(zone) {
  try {
    const { data } = await sb.rpc('anniversaires_du_jour');
    if (!data?.length || !zone) return;
    zone.innerHTML = `<div class="bandeau-anniv">
      <span class="anniv-icone">🎂</span>
      <div class="anniv-noms">${data.map((a) => `<a href="#/membre/${a.profil_id}" class="anniv-personne">${avatar(a.nom_complet, a.photo_path)}<span>Aujourd'hui, c'est l'anniversaire de <b>${esc(a.nom_complet)}</b>${a.age ? ` (${a.age} ans)` : ''} !</span></a>`).join('')}</div>
      ${data.length === 1 && data[0].profil_id !== etat.session.user.id ? `<a class="btn petit" href="#/messages/${data[0].profil_id}/anniversaire/-">🎉 Souhaiter</a>` : ''}
    </div>`;
  } catch (_) {}
}

// ---------- Suppression définitive du compte (demandée par le membre) ----------
function demanderSuppressionCompte() {
  if (etat.profil?.role === 'admin') return toast('Un compte administrateur ne peut pas être supprimé depuis l\'application.', true);
  ouvrirModale(`
    <h2 style="margin-top:0;color:var(--rouge)">Supprimer mon compte</h2>
    <p class="petit">La suppression est <b>définitive</b>. Seront effacés :</p>
    <ul class="petit doux" style="margin:0 0 10px;padding-left:18px">
      <li>votre profil, votre profil professionnel et votre CV ;</li>
      <li>vos publications, commentaires, « j'aime » et messages (y compris les messages vocaux) ;</li>
      <li>votre espace artiste, vos titres, audios, vidéos et pochettes ;</li>
      <li>vos téléchargements, billets et abonnement en cours.</li>
    </ul>
    <p class="doux petit">Les paiements déjà faits sont gardés pour la comptabilité, sans votre nom.</p>
    <label for="motif-suppr">Pourquoi partez-vous ? (facultatif)</label>
    <input id="motif-suppr" maxlength="300" placeholder="Votre avis nous aide à améliorer MongongoWay">
    <label for="confirme-suppr">Pour confirmer, écrivez <b>SUPPRIMER</b></label>
    <input id="confirme-suppr" autocomplete="off" autocapitalize="characters">
    <button class="btn danger plein" id="ok-suppr-compte" disabled>Supprimer définitivement</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#confirme-suppr').oninput = (e) => { $('#ok-suppr-compte').disabled = e.target.value.trim().toUpperCase() !== 'SUPPRIMER'; };
  $('#ok-suppr-compte').onclick = async () => {
    const b = $('#ok-suppr-compte'); b.disabled = true; b.textContent = 'Suppression en cours…';
    try {
      const { data, error } = await sb.functions.invoke('supprimer-compte', { body: { confirmation: 'SUPPRIMER', motif: $('#motif-suppr').value.trim() } });
      if (error || !data?.ok) throw new Error(data?.erreur || 'La suppression n\'a pas pu se faire. Réessayez plus tard.');
      audio.pause();
      try { await cacheVide(); } catch (_) {}
      fermerModale();
      await sb.auth.signOut();
      toast('Votre compte a été supprimé. Merci d\'avoir utilisé MongongoWay.');
      location.hash = '#/connexion';
    } catch (err) { b.disabled = false; b.textContent = 'Supprimer définitivement'; toast(err.message, true); }
  };
}
// Après suppression du compte : on efface aussi les téléchargements gardés sur ce téléphone
async function cacheVide() {
  await caches.delete(CACHE_HORS_LIGNE);
  try { indexedDB.deleteDatabase('mongongo-coffre'); } catch (_) {}
}

// Page d'un membre : son nom, sa page artiste éventuelle, et le bouton « Envoyer un message »
// ---------- Espace « Administration B » ----------
async function basculerModerateur(id, nom, oui) {
  if (!confirm(oui ? `Nommer ${nom} administrateur B ?\n\nIl pourra activer les publications en attente, voir qui est en ligne (sauf vous), publier sans validation et suivre la lecture biblique.` : `Retirer le rôle d'administrateur B à ${nom} ?`)) return false;
  const { error } = oui ? await sb.from('moderateurs').insert({ profil_id: id }) : await sb.from('moderateurs').delete().eq('profil_id', id);
  if (error) { erreur(error); return false; }
  toast(oui ? `🛡 ${nom} est maintenant administrateur B. Il a été prévenu.` : `Rôle retiré à ${nom}.`);
  return true;
}
async function vueModeration() {
  if (!estModerateur() && !estAdmin()) { location.hash = '#/accueil'; return; }
  const { data: pubs, error } = await sb.from('publications').select('*, profils!auteur_id(nom_complet, photo_path)').eq('statut', 'en_attente').order('cree_le');
  if (error) throw error;
  const l = pubs || [];
  vue.innerHTML = `
    <h1>🛡 Administration B</h1>
    <p class="doux petit">Vous aidez l'administrateur à faire vivre MongongoWay. Vos publications paraissent directement, sans validation.</p>
    <div class="grille-moderation">
      <button class="carte" id="mod-en-ligne"><b>● En ligne maintenant</b><br><span class="doux petit">qui est connecté, depuis quand, historique</span></button>
      <a class="carte" href="#/bible/suivi"><b>📖 Lecture biblique</b><br><span class="doux petit">qui a lu, qui n'a pas lu · encourager</span></a>
    </div>
    <h2>Publications à activer (${l.length})</h2>
    <div id="mod-pubs">${l.map((p) => `
      <div class="carte" data-mod="${p.id}">
        <div class="doux petit">${p.type === 'evenement' ? '📅 Événement' : '✦ Publication'} · <b>${esc(p.profils?.nom_complet || 'Membre')}</b> · ${momentPrecis(p.cree_le)}</div>
        ${p.type === 'evenement' ? `<h3 style="margin:8px 0 2px">${esc(p.evt_titre || '')}</h3><div class="doux petit">${dateEvenement(p.evt_date)}${p.evt_lieu ? ' · ' + esc(p.evt_lieu) : ''}</div>` : ''}
        ${p.texte ? `${blocTexte(p.texte)}` : ''}
        ${p.video_path ? `<video src="${esc(urlVideoPub(p.video_path))}" controls playsinline preload="metadata" class="pub-video-admin"></video>` : ''}${galerie(p)}
        <div class="boutons"><button class="btn petit" data-activer="${p.id}">✓ Activer la publication</button></div>
      </div>`).join('') || '<div class="vide">Aucune publication en attente. 🙏</div>'}</div>
    <p class="doux petit" style="margin-top:14px">Une publication qui ne convient pas : laissez-la en attente, l'administrateur s'en occupera.</p>`;
  $('#mod-en-ligne').onclick = () => fenetreEnLigne();
  $('#mod-pubs').onclick = async (e) => {
    const b = e.target.closest('[data-activer]'); if (!b) return;
    b.disabled = true;
    const { error: e2 } = await sb.from('publications').update({ statut: 'publie' }).eq('id', b.dataset.activer);
    if (e2) { b.disabled = false; return erreur(e2); }
    toast('✓ Publication activée : visible par tous.');
    vueModeration(); majAlertesAdmin();
  };
}
// ---------- 🔑 Mot de passe oublié : réinitialisation par l'administrateur, puis nouveau mot de passe choisi par le membre ----------
// 🛡 Après un signalement : interdire de publier pendant un temps, ou lire chaque publication avant validation
async function fenetreRestriction(id, nom) {
  const { data: r } = await sb.from('restrictions_publication').select('*').eq('profil_id', id).maybeSingle();
  const { data: nbv } = await sb.rpc('publications_validees', { p_profil: id });
  const actifInterdit = r?.interdit_jusqua && new Date(r.interdit_jusqua) > new Date();
  ouvrirModale(`<h2 style="margin-top:0">🛡 Droit de publier</h2>
    <p style="margin-top:0"><b>${esc(nom || 'Ce membre')}</b> · ${nbv ?? 0} publication${nbv > 1 ? 's' : ''} validée${nbv > 1 ? 's' : ''}
      ${(nbv ?? 0) >= 5 ? ' · publie librement' : ` · encore ${5 - (nbv ?? 0)} à valider avant de publier librement`}</p>
    <div class="carte" style="margin:8px 0">
      ${actifInterdit ? `<p>⛔ <b>Interdit de publier</b> jusqu'au ${momentPrecis(r.interdit_jusqua)}.</p>` : '<p class="doux petit" style="margin:0 0 6px">⛔ Interdire de publier pendant :</p>'}
      <div class="boutons">${[[1, '1 jour'], [3, '3 jours'], [7, '7 jours'], [30, '30 jours']].map(([j, t]) => `<button class="btn ${actifInterdit ? 'secondaire' : 'danger'} petit" data-jours="${j}">${t}</button>`).join('')}
        ${actifInterdit ? '<button class="btn petit" data-jours="0">Lever l\'interdiction</button>' : ''}</div>
    </div>
    <div class="carte" style="margin:8px 0">
      <label class="interrupteur-ligne" style="margin:0"><input type="checkbox" id="rs-surv" ${r?.surveillance ? 'checked' : ''}> <span>👁 <b>Lire avant publication</b><br><span class="doux petit">Chaque publication de ce membre attend votre validation, même après ses 5 premières.</span></span></label>
    </div>
    <label for="rs-motif">Motif (facultatif)</label><input id="rs-motif" maxlength="500" value="${esc(r?.motif || '')}" placeholder="Ex. : publication signalée pour propos déplacés">
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  const enregistrer = async (champs, message) => {
    const { error } = await sb.from('restrictions_publication').upsert({ profil_id: id, motif: $('#rs-motif').value.trim() || null, decide_par: etat.session.user.id, decide_le: new Date().toISOString(), ...champs });
    if (error) return erreur(error);
    toast(message); fenetreRestriction(id, nom);
  };
  $$('[data-jours]').forEach((b) => b.onclick = () => {
    const j = Number(b.dataset.jours);
    enregistrer({ interdit_jusqua: j ? new Date(Date.now() + j * 864e5).toISOString() : null, surveillance: $('#rs-surv').checked },
      j ? `⛔ ${nom || 'Le membre'} ne peut plus publier pendant ${j} jour${j > 1 ? 's' : ''}.` : '✓ Interdiction levée.');
  });
  $('#rs-surv').onchange = (e) => enregistrer({ surveillance: e.target.checked, interdit_jusqua: actifInterdit ? r.interdit_jusqua : null },
    e.target.checked ? '👁 Ses publications seront lues avant d\'être visibles.' : '✓ Il publie de nouveau librement (s\'il a 5 publications validées).');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-restreindre]');
  if (b) { e.preventDefault(); fenetreRestriction(b.dataset.restreindre, b.dataset.nom); }
});
function reinitialiserMotDePasse(p) {
  ouvrirModale(`<h2 style="margin-top:0">🔑 Réinitialiser le mot de passe</h2>
    <p>Un <b>mot de passe provisoire</b> sera créé pour <b>${esc(p.nom_complet || 'ce membre')}</b>. À sa prochaine connexion, il devra choisir lui-même un nouveau mot de passe.</p>
    <p class="doux petit">Faites-le seulement si la personne vous l'a demandé (mot de passe oublié). Son ancien mot de passe ne fonctionnera plus.</p>
    <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="rm-ok">Réinitialiser</button></div>`);
  $('#rm-ok').onclick = async (e) => {
    e.currentTarget.disabled = true;
    const { data, error } = await sb.functions.invoke('reinitialiser-mdp', { body: { profil_id: p.id } });
    let msg = data?.erreur;
    if (error) { try { msg = (await error.context?.json?.())?.erreur || error.message; } catch (_) { msg = error.message; } }
    if (msg || !data?.mot_de_passe) { fermerModale(); return toast(msg || 'Réinitialisation impossible.', true); }
    const mdp = data.mot_de_passe;
    let tel = '';
    try { tel = ((await sb.rpc('telephones_membres', { p_ids: [p.id] })).data || [])[0]?.telephone || ''; } catch (_) {}
    const prenom = (p.nom_complet || '').trim().split(/\s+/)[0] || '';
    const texte = `Bonjour ${prenom}, votre mot de passe MongongoWay a été réinitialisé.\nMot de passe provisoire : ${mdp}\nConnectez-vous avec votre numéro et ce mot de passe : l'application vous demandera d'en choisir un nouveau. 🙏\n${URL_APPLI}`;
    const wa = tel ? `https://wa.me/${tel.replace(/\D/g, '')}?text=${encodeURIComponent(texte)}` : `https://wa.me/?text=${encodeURIComponent(texte)}`;
    ouvrirModale(`<h2 style="margin-top:0">✅ Mot de passe réinitialisé</h2>
      <p>Mot de passe provisoire de <b>${esc(p.nom_complet || 'ce membre')}</b> :</p>
      <div class="mdp-provisoire">${esc(mdp)}</div>
      <p class="doux petit">Il ne sera plus affiché après fermeture. Transmettez-le à la personne : elle choisira son propre mot de passe à la connexion.</p>
      <div class="boutons" style="margin-top:8px"><a class="btn" href="${wa}" target="_blank" rel="noopener">💬 Envoyer par WhatsApp${tel ? '' : ' (choisir le contact)'}</a><button class="btn secondaire" id="rm-copier">📋 Copier</button></div>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Fermer</button>`);
    $('#rm-copier').onclick = async () => { try { await navigator.clipboard.writeText(texte); toast('✓ Message copié.'); } catch (_) { toast('Copie impossible : notez le mot de passe.', true); } };
  };
}
document.addEventListener('click', (e) => { if (e.target.closest('#changer-mdp')) { e.preventDefault(); choisirNouveauMotDePasse(false); } });
// À la connexion : si l'administrateur a réinitialisé le mot de passe, le membre doit en choisir un nouveau
async function verifierMotDePasseAChanger() {
  try {
    const { data } = await sb.from('mdp_a_changer').select('profil_id').eq('profil_id', etat.session.user.id).maybeSingle();
    if (data) choisirNouveauMotDePasse(true);
  } catch (_) {}
}
function choisirNouveauMotDePasse(oblige = false) {
  ouvrirModale(`<h2 style="margin-top:0">🔑 ${oblige ? 'Choisissez votre nouveau mot de passe' : 'Changer mon mot de passe'}</h2>
    ${oblige ? '<p>Votre mot de passe a été réinitialisé par l\'administrateur. Choisissez maintenant un mot de passe personnel, que vous seul connaissez.</p>' : ''}
    <label for="nmdp1">Nouveau mot de passe</label><input id="nmdp1" type="password" minlength="6" autocomplete="new-password" placeholder="6 caractères minimum">
    <label for="nmdp2">Confirmez</label><input id="nmdp2" type="password" minlength="6" autocomplete="new-password">
    <div class="actions-modale">${oblige ? '' : '<button class="btn secondaire" data-fermer>Annuler</button>'}<button class="btn" id="nmdp-ok">Enregistrer</button></div>`);
  if (oblige) $('#modale').classList.add('obligatoire');   // impossible de fermer sans choisir un mot de passe
  $('#nmdp1').focus();
  $('#nmdp-ok').onclick = async (e) => {
    const a = $('#nmdp1').value, b = $('#nmdp2').value;
    if (a.length < 6) return toast('Le mot de passe doit avoir au moins 6 caractères.', true);
    if (a !== b) return toast('Les deux mots de passe ne sont pas identiques.', true);
    if (/^mw\d{6}$/.test(a)) return toast('Choisissez un mot de passe différent du mot de passe provisoire.', true);
    e.currentTarget.disabled = true;
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) { e.currentTarget.disabled = false; return erreur(error); }
    await sb.from('mdp_a_changer').delete().eq('profil_id', etat.session.user.id);
    fermerModale(); toast('✅ Nouveau mot de passe enregistré. Retenez-le bien !');
  };
}

// ---------- Page Artiste / Dirigeant : laisser un message, photos de scène ----------
function laisserMessagePage(cible, nom, apres) {
  ouvrirModale(`<h2 style="margin-top:0">✉️ Message à ${esc(nom || 'la page')}</h2>
    <p class="doux petit" style="margin-top:0">Votre message arrive dans la messagerie de ${esc(nom || 'la page')}. Il ne s'affiche pas dans la vôtre ; si ${esc(nom || 'la page')} répond, la réponse arrivera dans vos messages, avec le rappel de votre message.</p>
    <textarea id="msg-page" maxlength="2000" rows="5" placeholder="Votre message, votre préoccupation…"></textarea>
    <div class="actions-modale"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn" id="envoyer-page">Envoyer</button></div>`);
  $('#msg-page').focus();
  $('#envoyer-page').onclick = async (e) => {
    const contenu = $('#msg-page').value.trim(); if (!contenu) return toast('Écrivez votre message.', true);
    e.currentTarget.disabled = true;
    const { error } = await sb.from('messages').insert({ expediteur_id: etat.session.user.id, destinataire_id: cible, contenu, contexte_type: 'page', contexte_id: null, contexte_libelle: null });
    if (error) { e.currentTarget.disabled = false; return erreur(error); }
    fermerModale(); toast(`✉️ Message envoyé à ${nom || 'la page'}. Sa réponse arrivera dans vos messages.`);
    apres?.();
  };
}
const urlScene = (c) => sb.storage.from('scene').getPublicUrl(c).data.publicUrl;
async function zonePageSpeciale(zone, p, genre, moi) {
  if (!zone) return;
  const { data: photos } = await sb.from('photos_scene').select('id, chemin, legende').eq('profil_id', p.id).order('cree_le', { ascending: false });
  const liste = photos || [];
  const peutRetirer = moi || estAdmin() || estModerateur();
  zone.innerHTML = `
    ${moi ? '' : `<div class="carte page-message"><b>✉️ Laisser un message à ${esc(p.nom_complet || 'la page')}</b>
      <p class="doux petit" style="margin:4px 0 8px">Une question, un témoignage, une invitation ? ${esc(p.nom_complet || 'La page')} vous répondra dans vos messages.</p>
      <button class="btn plein" id="btn-message-page">✉️ Écrire un message</button></div>`}
    ${liste.length || moi ? `<h2 style="margin-bottom:8px">📸 ${genre === 'artiste' ? 'Photos de scène' : 'Photos'} ${liste.length ? `<span class="doux petit">(${liste.length})</span>` : ''}</h2>
    <div class="galerie-scene">
      ${moi ? `<label class="scene-ajout"><input type="file" id="ajout-scene" accept="image/*" multiple hidden><span>＋</span><small>Ajouter</small></label>` : ''}
      ${liste.map((x, k) => `<div class="scene-photo"><img src="${esc(urlScene(x.chemin))}" alt="" loading="lazy" data-scene="${k}">${peutRetirer ? `<button class="scene-suppr" data-scene-suppr="${x.id}" aria-label="Retirer la photo">✕</button>` : ''}</div>`).join('')}
    </div>` : ''}`;
  $('#btn-message-page')?.addEventListener('click', () => laisserMessagePage(p.id, p.nom_complet));
  zone.querySelectorAll('[data-scene]').forEach((im) => im.onclick = () => visionneuse(liste.map((x) => urlScene(x.chemin)), Number(im.dataset.scene)));
  zone.querySelectorAll('[data-scene-suppr]').forEach((b) => b.onclick = async () => {
    if (!confirm('Retirer cette photo ? Elle sera supprimée définitivement.')) return;
    const { error } = await sb.from('photos_scene').delete().eq('id', b.dataset.sceneSuppr);
    if (error) return erreur(error);
    toast('Photo retirée.'); zonePageSpeciale(zone, p, genre, moi);
  });
  $('#ajout-scene')?.addEventListener('change', async (e) => {
    const fichiers = [...e.target.files].slice(0, 10); e.target.value = '';
    if (!fichiers.length) return;
    toast(`Envoi de ${fichiers.length} photo${fichiers.length > 1 ? 's' : ''}…`);
    let ok = 0;
    for (const f of fichiers) {
      try {
        const img = await reduireImage(f);
        if (img.size > 5 * 1024 * 1024) { toast('Une photo est trop lourde (5 Mo max.).', true); continue; }
        const chemin = `${p.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${img.type === 'image/png' ? 'png' : img.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const up = await sb.storage.from('scene').upload(chemin, img, { contentType: img.type || 'image/jpeg' });
        if (up.error) throw up.error;
        const { error } = await sb.from('photos_scene').insert({ chemin });
        if (error) { sb.storage.from('scene').remove([chemin]); throw error; }
        ok++;
      } catch (err) { erreur(err); }
    }
    if (ok) toast(`📸 ${ok} photo${ok > 1 ? 's' : ''} ajoutée${ok > 1 ? 's' : ''}.`);
    zonePageSpeciale(zone, p, genre, moi);
  });
}

async function vueMembre(id) {
  chargement();
  const uid = etat.session.user.id;
  await Promise.all([chargerMesBlocages(), chargerPagesSpeciales().catch(() => pagesSpeciales)]);
  const genrePage = pagesSpeciales.get(id);
  const moi = id === uid;
  const [{ data: p, error }, { data: art }, { data: pro }, { data: cpt }, { data: liens }, { data: pubs }, { data: directs }, { data: mesJaimes }] = await Promise.all([
    sb.from('profils').select('id, nom_complet, role, cree_le, photo_path').eq('id', id).maybeSingle(),
    sb.from('artistes').select('id, nom_scene').eq('profil_id', id).eq('statut', 'valide').maybeSingle(),
    sb.from('profils_pro').select('profil_id, titre').eq('profil_id', id).maybeSingle(),
    sb.rpc('compteurs_priorites', { p: id }),
    sb.from('priorites').select('profil_id, cible_id, cree_le, choisi:profils!cible_id(id, nom_complet, photo_path), choisit:profils!profil_id(id, nom_complet, photo_path)').or(moi ? `profil_id.eq.${uid},cible_id.eq.${uid}` : `and(profil_id.eq.${uid},cible_id.eq.${id}),and(profil_id.eq.${id},cible_id.eq.${uid})`),
    sb.from('publications').select('*, profils!auteur_id(nom_complet, photo_path), categories_billets(id, nom, prix, devise, ordre), evenement:publications!evenement_id(evt_titre, evt_date, evt_lieu, image_path, images)').eq('auteur_id', id).in('type', ['message', 'evenement']).order('cree_le', { ascending: false }).limit(100),
    sb.from('directs').select('id, titre, statut, debut_prevu, demarre_le, cree_le').eq('cree_par', id).order('cree_le', { ascending: false }).limit(30),
    sb.from('publication_jaimes').select('publication_id, reaction').eq('profil_id', uid)
  ]);
  if (error) throw error;
  if (!p) { vue.innerHTML = '<div class="vide">Membre introuvable.</div>'; return; }
  const aimes = new Set((mesJaimes || []).map((x) => x.publication_id));
  (mesJaimes || []).forEach((x) => mesReactions.set(x.publication_id, x.reaction || '❤️'));
  const jeLaiChoisi = (liens || []).some((l) => l.profil_id === uid && l.cible_id === id);
  const ilMaChoisi = (liens || []).some((l) => l.profil_id === id && l.cible_id === uid);
  const mesChoix = moi ? (liens || []).filter((l) => l.profil_id === uid) : [];
  const choisiPar = moi ? (liens || []).filter((l) => l.cible_id === uid) : [];
  const choisisParMoi = new Set(mesChoix.map((l) => l.cible_id));
  // Tout ce que la personne a partagé, du plus récent au plus ancien
  const dateDe = (x) => new Date(x._direct ? (x.demarre_le || x.debut_prevu || x.cree_le) : (x.publie_le || x.cree_le));
  const elements = [...(pubs || []).filter((x) => x.statut === 'publie' || moi), ...(directs || []).filter((d) => d.statut !== 'annule').map((d) => ({ ...d, _direct: true }))]
    .sort((a, b) => dateDe(b) - dateDe(a));
  const urlPhoto = urlPhotoProfil(p.photo_path);
  const nb = cpt || { priorites: 0, choisi_par: 0 };
  lectureSeule = true;
  const timeline = elements.map((x) => x._direct
    ? `<a class="carte direct-ligne" href="#/direct/${x.id}"><span class="direct-ico">${x.statut === 'en_direct' ? '🔴' : '📺'}</span><div style="flex:1;min-width:0"><b>${esc(x.titre || 'Direct')}</b><div class="doux petit">${x.statut === 'en_direct' ? 'En direct maintenant' : x.statut === 'programme' ? 'Direct prévu le ' + momentPrecis(x.debut_prevu) : 'Direct du ' + momentPrecis(x.demarre_le || x.debut_prevu || x.cree_le)}</div></div><span class="doux">›</span></a>`
    : x.type === 'evenement' ? carteEvenement(x, aimes, new Date(x.evt_date) < debutDuJour()) : cartePublication(x, aimes)).join('');
  lectureSeule = false;
  const lieuMembre = estAdmin() || moi ? (await sb.from('localisations').select('pays, ville').eq('profil_id', p.id).maybeSingle()).data : null;
  const estModB = estAdmin() && !moi ? !!(await sb.from('moderateurs').select('profil_id').eq('profil_id', p.id).maybeSingle()).data : false;
  vue.innerHTML = `
    <div class="carte-profil ${genrePage ? 'tete-page ' + genrePage : ''}">
      <div class="cp-bandeau"></div>
      <div class="cp-tete">
        <button class="photo-membre" id="photo-membre" ${urlPhoto ? '' : 'disabled'} title="${urlPhoto ? 'Afficher en grand' : ''}"><span class="avec-badge-page grand">${avatar(p.nom_complet, p.photo_path, 'avatar')}${badgePage(genrePage)}</span></button>
        <h1>${esc(p.nom_complet || 'Membre')}</h1>
        ${moi ? '' : `<div class="petit" data-presence="${p.id}"></div>`}
        <div class="cp-puces">
          <span class="cp-puce ${genrePage ? 'page ' + genrePage : ''}">${genrePage ? (genrePage === 'artiste' ? '★ Page Artiste' : '👑 Dirigeant') : p.role === 'admin' ? '🛡 Administrateur' : art ? '♪ Artiste' : '🙏 Croyant'}</span>
          ${pro?.titre ? `<span class="cp-puce">💼 ${esc(pro.titre)}</span>` : ''}
          <span class="cp-puce">📅 depuis ${esc(dateCourte(p.cree_le))}</span>
        </div>
        <div class="secteurs-art" data-secteurs="${p.id}"></div>
      </div>
      <div class="cp-stats">
        <div><b>${nb.priorites}</b><span>priorité${nb.priorites > 1 ? 's' : ''}</span></div>
        <div><b>${nb.choisi_par}</b><span>l'${nb.choisi_par > 1 ? 'ont' : 'a'} choisi${moi ? '(e)' : ''}</span></div>
        <div><b>${elements.length}</b><span>partage${elements.length > 1 ? 's' : ''}</span></div>
      </div>
      <div class="cp-actions">
        ${moi ? '<a class="btn plein" href="#/profil">⚙ Paramètres du profil</a>'
          : `${genrePage && !contactDirectPermis(p.id) ? '' : `<a class="btn" href="#/messages/${p.id}">✉ Message</a>`}
            ${genrePage ? `<span class="btn secondaire" style="cursor:default" title="Les pages Artiste et Dirigeant sont automatiquement prioritaires pour tous">${genrePage === 'artiste' ? '★' : '👑'} Prioritaire</span>`
              : `<button class="btn ${jeLaiChoisi ? 'secondaire' : ''}" id="btn-priorite">${jeLaiChoisi ? '⭐ Priorité' : ilMaChoisi ? '⭐ Choisir aussi' : '☆ Ma priorité'}</button>`}
            <button class="btn secondaire cp-plus" id="cp-plus" title="Plus d'actions">⋯</button>`}
      </div>
      ${moi ? '' : `<div class="cp-plus-menu" id="cp-plus-menu" hidden>
        <button class="btn secondaire petit" id="btn-bloquer">${mesBlocages.has(p.id) ? '✓ Débloquer' : '🚫 Bloquer'}</button>
        <button class="btn secondaire petit" id="btn-signaler-membre">⚑ Signaler</button></div>`}
    </div>
    ${!moi && ilMaChoisi ? `<div class="bandeau-priorite">⭐ <span><b>${esc(p.nom_complet || 'Ce membre')}</b> vous a choisi(e) comme priorité.${jeLaiChoisi ? ' Vous êtes priorités l\'un de l\'autre : vous partagez vos anniversaires.' : ''}</span></div>` : ''}
    ${estAdmin() || moi || art || pro ? `<div class="carte cp-apropos"><h3>À propos</h3>
      ${estAdmin() || moi ? `<div class="cp-ligne" title="Visible seulement par ${moi && !estAdmin() ? 'vous et ' : ''}l'administration">📍 ${lieuMembre ? esc(lieuMembre.ville + ', ' + lieuMembre.pays) : '<span class="doux">pays et ville non renseignés</span>'} <span class="doux petit">· 🔒 ${moi && !estAdmin() ? 'vous et l\'administration' : 'administration seulement'}</span></div>` : ''}
      ${art ? `<a class="cp-ligne" href="#/a/${art.id}">♪ Page artiste <span class="doux">›</span></a>` : ''}
      ${moi ? (pro
          ? `<a class="cp-ligne" href="#/cv/${p.id}">💼 Mon profil professionnel <span class="doux">voir ›</span></a><a class="cp-ligne" href="#/pro">✏️ Modifier mon profil professionnel <span class="doux">›</span></a>`
          : '<a class="cp-ligne cp-creer-pro" href="#/pro">💼 <span><b>Créer mon profil professionnel</b><br><span class="doux petit">Métier, expériences, CV : pour les recruteurs et le carnet d\'adresses</span></span> <span class="doux">›</span></a>')
        : pro ? `<a class="cp-ligne" href="#/cv/${p.id}">💼 Profil professionnel <span class="doux">›</span></a>` : ''}
    </div>` : ''}
    ${(estAdmin() || estModerateur()) && !moi ? `<details class="cp-admin"><summary>🛡 Administration</summary>
      <div class="cp-admin-corps">
        <div class="designer-page"><span class="doux petit">Page spéciale :</span>
          <button class="btn ${genrePage === 'artiste' ? '' : 'secondaire'} petit" data-page="artiste">★ Artiste</button>
          <button class="btn ${genrePage === 'dirigeant' ? '' : 'secondaire'} petit" data-page="dirigeant">👑 Dirigeant</button>
          ${genrePage ? '<button class="lien-bouton petit" data-page="">Retirer</button>' : ''}</div>
        <button class="btn secondaire petit" data-restreindre="${p.id}" data-nom="${esc(p.nom_complet || '')}">🛡 Droit de publier</button>
        ${estAdmin() ? '<button class="btn secondaire petit" id="reinit-mdp">🔑 Réinitialiser le mot de passe</button>' : ''}
        ${estAdmin() && p.role !== 'admin' ? (estModB ? '<div><span class="badge publie">🛡 Administrateur B</span> <button class="lien-bouton petit" id="mod-b" data-oui="0">Retirer ce rôle</button></div>' : '<button class="btn secondaire petit" id="mod-b" data-oui="1">🛡 Nommer administrateur B</button>') : ''}
      </div></details>` : ''}
    ${moi ? `<div class="carte" id="mes-priorites">
      <h3 style="margin-top:0">⭐ Mes priorités <span class="doux petit">(${mesChoix.length})</span></h3>
      <label class="interrupteur-ligne"><input type="checkbox" id="presence-visible" checked> <span>🟢 <b>Montrer ma présence en ligne</b> à mes priorités réciproques<br><span class="doux petit">Si vous la cachez, vous ne voyez pas non plus la leur.</span></span></label>
      <p class="doux petit" style="margin-top:0">${genrePage ? 'Votre page est prioritaire pour tous les membres. Vous, vous choisissez vos priorités parmi les membres (non artistes) : leurs actualités des dernières 48 h passent en tête de votre fil.' : 'Leurs actualités reçoivent une avance dans votre fil, qui reste mélangé pour varier la lecture.'} Les anniversaires ne sont partagés qu'entre priorités réciproques.</p>
      ${mesChoix.map((l) => `<div class="ligne-priorite" data-cible="${l.cible_id}">${avatar(l.choisi?.nom_complet, l.choisi?.photo_path, undefined, l.cible_id)}<a href="#/membre/${l.cible_id}" style="flex:1;min-width:0"><b>${esc(l.choisi?.nom_complet || 'Membre')}</b>${choisiPar.some((c) => c.profil_id === l.cible_id) ? `<div class="doux petit">⭐ Réciproque · <span data-presence="${l.cible_id}"></span></div>` : ''}</a><button class="btn secondaire petit" data-retirer-priorite>Retirer</button></div>`).join('') || '<p class="doux petit">Aucune priorité. Ouvrez le profil d\'un membre et touchez « ☆ Ma priorité ».</p>'}
      ${choisiPar.length ? `<h3>Ils vous ont choisi(e) <span class="doux petit">(${choisiPar.length})</span></h3>
      ${choisiPar.map((l) => `<div class="ligne-priorite" data-cible="${l.profil_id}">${avatar(l.choisit?.nom_complet, l.choisit?.photo_path, undefined, l.profil_id)}<a href="#/membre/${l.profil_id}" style="flex:1;min-width:0"><b>${esc(l.choisit?.nom_complet || 'Membre')}</b></a>${choisisParMoi.has(l.profil_id) ? '<span class="badge publie">⭐ Réciproque</span>' : pagesSpeciales.has(l.profil_id) ? '' : '<button class="btn petit" data-choisir-aussi>Choisir aussi</button>'}</div>`).join('')}` : ''}
    </div>` : ''}
    ${genrePage ? `<div id="zone-page-speciale"></div>` : ''}
    <h2>${moi ? 'Mes publications, événements et directs' : 'Publications, événements et directs'}</h2>
    <div id="fil-membre">${timeline || `<div class="vide"><span class="grand">✦</span>${moi ? 'Vous n\'avez encore rien partagé.' : 'Rien de partagé pour le moment.'}</div>`}</div>`;
  $('#photo-membre')?.addEventListener('click', () => { if (urlPhoto) visionneuse([urlPhoto]); });
  $('#cp-plus')?.addEventListener('click', () => { const m = $('#cp-plus-menu'); m.hidden = !m.hidden; });
  if (genrePage) zonePageSpeciale($('#zone-page-speciale'), p, genrePage, moi);
  $('#reinit-mdp')?.addEventListener('click', () => reinitialiserMotDePasse(p));
  vue.querySelectorAll('[data-page]').forEach((b) => b.onclick = async () => {
    const g = b.dataset.page || null;
    const { error: e2 } = await sb.rpc('definir_page', { p_profil: p.id, p_genre: g });
    if (e2) return erreur(e2);
    // on met tout de suite à jour la liste des pages (sinon le bouton « Retirer » n'apparaissait pas)
    if (g) pagesSpeciales.set(id, g); else pagesSpeciales.delete(id);
    try { await chargerPagesSpeciales(); } catch (_) {}
    toast(g ? `${p.nom_complet || 'Ce compte'} est maintenant une page ${NOM_PAGE[g]}.` : 'Page spéciale retirée : compte ordinaire.');
    await vueMembre(id);
    if (g === 'artiste') choisirSecteurs(id, p.nom_complet);
  });
  $('#btn-bloquer')?.addEventListener('click', () => basculerBlocage(id, p.nom_complet, () => vueMembre(id)));
  $('#btn-signaler-membre')?.addEventListener('click', () => signaler({ cible_profil_id: id }, 'ce membre'));
  const recharger = () => { chargerMesPriorites(); vueMembre(id); };
  $('#btn-priorite')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const r = jeLaiChoisi
      ? await sb.from('priorites').delete().eq('profil_id', uid).eq('cible_id', id)
      : await sb.from('priorites').insert({ profil_id: uid, cible_id: id });
    if (r.error && r.error.code !== '23505') { b.disabled = false; return erreur(r.error); }
    toast(jeLaiChoisi ? 'Retiré(e) de vos priorités.' : `⭐ ${p.nom_complet || 'Ce membre'} est dans vos priorités : il (elle) en est informé(e).`);
    recharger();
  });
  majPresences(vue);
  if ($('#presence-visible')) {
    sb.from('presence_reglages').select('visible').eq('profil_id', uid).maybeSingle().then(({ data }) => { if (data && $('#presence-visible')) $('#presence-visible').checked = data.visible; });
    $('#presence-visible').onchange = async (e) => {
      const visible = e.target.checked;
      const { error } = await sb.from('presence_reglages').upsert({ profil_id: uid, visible, modifie_le: new Date().toISOString() });
      if (error) { e.target.checked = !visible; return erreur(error); }
      toast(visible ? '🟢 Vos priorités réciproques voient quand vous êtes en ligne.' : 'Présence cachée : personne ne voit quand vous êtes en ligne.');
      majPresences(vue, true);
    };
  }
  $('#mes-priorites')?.addEventListener('click', async (e) => {
    const ligne = e.target.closest('[data-cible]'); if (!ligne) return;
    const cible = ligne.dataset.cible;
    if (e.target.closest('[data-retirer-priorite]')) {
      const { error: e2 } = await sb.from('priorites').delete().eq('profil_id', uid).eq('cible_id', cible);
      if (e2) return erreur(e2);
      toast('Retiré(e) de vos priorités.'); return recharger();
    }
    if (e.target.closest('[data-choisir-aussi]')) {
      const { error: e2 } = await sb.from('priorites').insert({ profil_id: uid, cible_id: cible });
      if (e2 && e2.code !== '23505') return erreur(e2);
      toast('⭐ Priorité réciproque.'); return recharger();
    }
  });
  $('#mod-b')?.addEventListener('click', async (e) => { if (await basculerModerateur(p.id, p.nom_complet || 'ce membre', e.currentTarget.dataset.oui === '1')) vueMembre(id); });
  // Photos, j'aime et commentaires (sans modification possible ici)
  $('#fil-membre').onclick = async (e) => {
    const carte = e.target.closest('[data-pub]'); if (!carte) return;
    const x = (pubs || []).find((y) => y.id === carte.dataset.pub); if (!x) return;
    const ph = e.target.closest('[data-photo]');
    if (ph) return visionneuse(photosDe(x), Number(ph.dataset.photo));
    const phe = e.target.closest('[data-photo-evt]');
    if (phe) return visionneuse(photosDe(x.evenement), Number(phe.dataset.photoEvt));
    if (e.target.closest('[data-billet]')) return ouvrirBillet(x);
    if (e.target.closest('[data-jaime]')) {
      if (x.statut !== 'publie') return toast('Disponible après validation.');
      const b = e.target.closest('[data-jaime]'); b.disabled = true;
      const r = aimes.has(x.id)
        ? await sb.from('publication_jaimes').delete().eq('publication_id', x.id).eq('profil_id', uid)
        : await sb.from('publication_jaimes').insert({ publication_id: x.id, profil_id: uid, reaction: reactionAuto(x.id) });
      b.disabled = false;
      if (r.error) return erreur(r.error);
      if (aimes.has(x.id)) { aimes.delete(x.id); mesReactions.delete(x.id); x.nb_jaime = Math.max(0, x.nb_jaime - 1); } else { aimes.add(x.id); x.nb_jaime++; }
      majJaime(carte, aimes.has(x.id), x.nb_jaime);
    }
    if (e.target.closest('[data-qui-aime]')) return quiAime(x);
    if (e.target.closest('[data-com]')) {
      if (x.statut !== 'publie') return toast('Disponible après validation.');
      const zone = $('.zone-com', carte);
      if (zone && !zone.classList.toggle('cache')) await chargerCommentaires(x, zone);
    }
  };
}

// =========================================================
// ALERTES DE L'ADMINISTRATEUR : demandes en attente de validation
// =========================================================
const VAPID_PUBLIQUE = 'BBlaKgmfda6ZrCyB1ipFmeAdU8sGnBvJE4xAGsaUHZmtb_yio7pC4Clc5_OCekb4vWcBUvFFmPAF4ZX-6hGyDIQ';
let nbDemandesPrec = null;

async function majAlertesAdmin() {
  const pastille = $('#pastille-admin');
  if (etat.session && estModerateur()) {
    const { count } = await sb.from('publications').select('id', { count: 'exact', head: true }).eq('statut', 'en_attente');
    const n = Number(count || 0);
    $$('[data-nb-admin]').forEach((x) => { x.textContent = n; x.classList.toggle('cache', !n); });
    const zone = $('#alerte-admin');
    if (zone) zone.innerHTML = n ? `<a class="alerte-admin" href="#/moderation">🛡 <span><b>${n} publication${n > 1 ? 's' : ''} à activer</b></span><span class="btn petit">Voir</span></a>` : '';
    return;
  }
  if (!etat.session || !estAdmin()) { pastille?.classList.add('cache'); return; }
  const { data, error } = await sb.rpc('nb_demandes_en_attente');
  if (error) return;
  const n = Number(data || 0);
  if (pastille) { pastille.textContent = n > 99 ? '99+' : String(n); pastille.classList.toggle('cache', !n); }
  $$('[data-nb-admin]').forEach((x) => { x.textContent = n; x.classList.toggle('cache', !n); });
  const zone = $('#alerte-admin');
  if (zone) zone.innerHTML = n ? `<a class="alerte-admin" href="#/admin">🔔 <span><b>${n} demande${n > 1 ? 's' : ''} en attente</b> de votre validation</span><span class="btn petit">Voir</span></a>` : '';
  // Nouvelle demande arrivée pendant que l'app est ouverte : on attire l'attention
  if (nbDemandesPrec !== null && n > nbDemandesPrec && document.visibilityState === 'visible') {
    toast(`🔔 Nouvelle demande à valider (${n} en attente)`);
    navigator.vibrate?.([200, 100, 200]);
  }
  nbDemandesPrec = n;
}
setInterval(() => { if (document.visibilityState === 'visible') majAlertesAdmin(); }, 45000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') majAlertesAdmin(); });

// ---------- Notifications sur le téléphone (même application fermée) ----------
const notifPossibles = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function cleVapid() {
  const b = atob(VAPID_PUBLIQUE.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - VAPID_PUBLIQUE.length % 4) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function abonnementActuel() {
  if (!notifPossibles()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
async function activerNotifications() {
  if (!notifPossibles()) throw new Error('Ce navigateur ne permet pas les notifications. Sur iPhone, installez d\'abord l\'application sur l\'écran d\'accueil.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications refusées. Autorisez-les dans les réglages du navigateur (icône 🔒 à côté de l\'adresse), puis réessayez.');
  const reg = await navigator.serviceWorker.ready;
  let abo = await reg.pushManager.getSubscription();
  if (!abo) abo = await Promise.race([
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleVapid() }),
    new Promise((_, ko) => setTimeout(() => ko(new Error('Le service de notifications ne répond pas. Vérifiez la connexion internet et réessayez.')), 25000))
  ]);
  const j = abo.toJSON();
  const appareil = /android/i.test(navigator.userAgent) ? 'Android' : /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone' : /windows/i.test(navigator.userAgent) ? 'Ordinateur Windows' : 'Autre';
  const { error } = await sb.from('push_abonnements').upsert({ endpoint: j.endpoint, profil_id: etat.session.user.id, p256dh: j.keys.p256dh, auth: j.keys.auth, appareil });
  if (error) throw error;
}
// ---- À l'ouverture : notifications toujours prêtes (sinon, pas d'appels ni de messages application fermée) ----
const AIDE_NOTIF_BLOQUEES = 'Ouvrez les Paramètres du téléphone → Applications → MongongoWay → Notifications → Autoriser. (Dans le navigateur : 🔒 à côté de l\'adresse → Notifications → Autoriser.)';
function bandeauNotifications(montrer, permis) {
  let b = $('#bandeau-notif');
  if (!montrer) { b?.remove(); document.body.classList.remove('avec-bandeau-notif'); return; }
  let cache = false; try { cache = localStorage.getItem('mw-notif-bandeau') === new Date().toDateString(); } catch (_) {}
  if (cache) return;
  if (!b) {
    b = document.createElement('div'); b.id = 'bandeau-notif'; b.className = 'bandeau-notif';
    $('header.entete').insertAdjacentElement('afterend', b);
  }
  b.innerHTML = `<span class="bn-ico">🔕</span><span class="bn-texte"><b>Notifications désactivées :</b> vous ne recevez ni appels ni messages quand l'application est fermée.</span>
    <button class="btn petit" id="bn-activer">${permis === 'denied' ? 'Comment faire' : 'Activer'}</button><button class="bn-fermer" id="bn-fermer" aria-label="Masquer pour aujourd'hui">✕</button>`;
  document.body.classList.add('avec-bandeau-notif');
  $('#bn-fermer').onclick = () => { try { localStorage.setItem('mw-notif-bandeau', new Date().toDateString()); } catch (_) {} bandeauNotifications(false); };
  $('#bn-activer').onclick = async (e) => {
    if (permis === 'denied') { ouvrirModale(`<h3 style="margin-top:0">🔔 Autoriser les notifications</h3><p>Les notifications ont été bloquées sur ce téléphone.</p><p class="doux">${AIDE_NOTIF_BLOQUEES}</p><p class="doux petit">Puis fermez et rouvrez MongongoWay.</p><div class="actions-modale"><button class="btn" data-fermer>J'ai compris</button></div>`); return; }
    e.target.disabled = true;
    try { await activerNotifications(); toast('🔔 Notifications activées : vous recevrez vos appels et messages.'); bandeauNotifications(false); }
    catch (err) { erreur(err); e.target.disabled = false; verifierNotifications(0, true); }
  };
}
async function verifierNotifications(essai = 0, sansFenetre = false) {
  try {
    if (!etat.session || !notifPossibles()) return;
    const permis = Notification.permission;
    if (permis === 'granted') {
      // Déjà autorisé : on (ré)enregistre cet appareil sans rien demander (utile après une réinstallation)
      try { await activerNotifications(); } catch (_) {}
      bandeauNotifications(false);
      return;
    }
    bandeauNotifications(true, permis);
    if (permis !== 'default' || sansFenetre) return;
    let vu = null; try { vu = localStorage.getItem('mw-notif-invite'); } catch (_) {}
    if (vu === new Date().toDateString()) return;
    if (!$('#modale').classList.contains('cache')) { if (essai < 24) setTimeout(() => verifierNotifications(essai + 1), 5000); return; }
    try { localStorage.setItem('mw-notif-invite', new Date().toDateString()); } catch (_) {}
    ouvrirModale(`<div style="text-align:center"><div style="font-size:46px">🔔</div>
      <h3 style="margin:6px 0">Ne manquez plus vos appels ni vos messages</h3>
      <p class="doux">Activez les notifications : quand un frère ou une sœur vous appelle ou vous écrit, votre téléphone vous prévient, <b>même si MongongoWay est fermée</b>.</p></div>
      <div class="actions-modale"><button class="btn secondaire" data-fermer>Plus tard</button><button class="btn" id="notif-invite-ok">🔔 Activer</button></div>`);
    $('#notif-invite-ok').onclick = async (e) => {
      e.target.disabled = true;
      try { await activerNotifications(); fermerModale(); toast('🔔 Notifications activées : vous recevrez vos appels et messages.'); bandeauNotifications(false); }
      catch (err) { fermerModale(); erreur(err); verifierNotifications(0, true); }
    };
  } catch (_) {}
}
// Étape de bienvenue (juste après l'inscription) : un seul bouton, qui ouvre la demande d'Android
function accueilNotifications() {
  if (!etat.session || !notifPossibles() || Notification.permission !== 'default') { try { localStorage.removeItem('mw-accueil-notif'); } catch (_) {} return; }
  if (!$('#modale').classList.contains('cache')) { setTimeout(accueilNotifications, 1500); return; }
  const prenom = (etat.profil?.nom_complet || '').trim().split(/\s+/)[0] || '';
  ouvrirModale(`<div class="accueil-notif"><div class="an-cloche">🔔</div>
    <h2 style="margin:6px 0 4px">Bienvenue${prenom ? ' ' + esc(prenom) : ''} ! 🙏</h2>
    <p style="margin:0 0 10px">Dernière étape : <b>activez les notifications</b> pour ne rien manquer, même quand MongongoWay est fermée.</p>
    <ul class="an-liste"><li>📞 les <b>appels</b> des croyants</li><li>💬 vos <b>messages</b></li><li>📖 le <b>verset du jour</b> et vos rappels de lecture</li><li>🔴 les <b>directs</b> et les nouveautés</li></ul>
    <button class="btn plein grand-bouton" id="an-activer">🔔 Activer les notifications</button>
    <p class="doux petit" style="margin:8px 0 0">Le téléphone va vous demander l'autorisation : touchez <b>« Autoriser »</b>.</p>
    <button class="lien-bouton petit" id="an-plus-tard" style="margin-top:6px">Plus tard</button></div>`);
  $('#modale').classList.add('obligatoire');
  const fin = () => { try { localStorage.removeItem('mw-accueil-notif'); } catch (_) {} $('#modale').classList.remove('obligatoire'); fermerModale(); };
  $('#an-plus-tard').onclick = () => { fin(); try { localStorage.setItem('mw-notif-invite', new Date().toDateString()); } catch (_) {} bandeauNotifications(true, Notification.permission); };
  $('#an-activer').onclick = async (e) => {
    e.currentTarget.disabled = true; e.currentTarget.textContent = '⏳ Activation…';
    try { await activerNotifications(); fin(); toast('🔔 Notifications activées : vous recevrez vos appels et messages.'); bandeauNotifications(false); }
    catch (err) { fin(); erreur(err); verifierNotifications(0, true); }
  };
}
async function testerNotification() {
  const { data, error } = await sb.functions.invoke('notifier-admin', { body: { test: true } });
  if (error) throw error;
  if (!data?.envoye) throw new Error('Aucun appareil n\'a reçu le test. Désactivez puis réactivez les notifications.');
}
async function carteNotifications(zone) {
  if (!zone) return;
  const permis = notifPossibles() ? Notification.permission : 'impossible';
  const abo = permis === 'granted' ? await abonnementActuel().catch(() => null) : null;
  const actives = permis === 'granted' && !!abo;
  zone.innerHTML = `<div class="carte carte-notif ${actives ? 'ok' : ''}">
    <div style="display:flex;gap:12px;align-items:center">
      <span style="font-size:26px">${actives ? '🔔' : '🔕'}</span>
      <div style="flex:1;min-width:0"><b>Notifications sur cet appareil : ${actives ? 'activées' : 'désactivées'}</b>
        <div class="doux petit">${actives ? (estAdmin() ? 'Vous êtes prévenu des demandes à valider, des réponses, des commentaires et des directs, même application fermée.' : 'Vous êtes prévenu des appels, des messages, des réponses à vos commentaires et des directs, même application fermée.')
          : permis === 'impossible' ? 'Ce navigateur ne gère pas les notifications. Sur iPhone : installez l\'application sur l\'écran d\'accueil, puis ouvrez-la depuis l\'icône.'
          : permis === 'denied' ? 'Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur (🔒 à côté de l\'adresse).'
          : (estAdmin() ? 'Activez-les pour être prévenu de chaque nouvelle demande, même quand l\'application est fermée.' : 'Activez-les pour recevoir vos appels et vos messages, même application fermée.')}</div></div>
    </div>
    <div class="boutons">${actives ? (estAdmin() ? '<button class="btn secondaire petit" id="notif-test">Envoyer une notification de test</button>' : '')
      : permis !== 'impossible' ? '<button class="btn petit" id="notif-activer">🔔 Activer les notifications</button>' : ''}</div>
  </div>`;
  $('#notif-activer', zone)?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await activerNotifications(); toast('Notifications activées sur cet appareil.'); carteNotifications(zone); }
    catch (err) { erreur(err); e.target.disabled = false; }
  });
  $('#notif-test', zone)?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await testerNotification(); toast('Notification de test envoyée : elle arrive dans quelques secondes.'); }
    catch (err) { erreur(err); }
    e.target.disabled = false;
  });
}

// =========================================================
// PROFIL PROFESSIONNEL (CV) ET RECRUTEURS
// =========================================================
const DISPOS = { disponible: 'Disponible tout de suite', a_l_ecoute: 'En poste, ouvert aux offres', indisponible: 'Pas disponible' };
const TYPES_POSTE = ['Temps plein', 'Temps partiel', 'Stage', 'Mission', 'Bénévolat'];
const NIVEAUX_COMP = { debutant: 'Débutant', intermediaire: 'Intermédiaire', confirme: 'Confirmé' };
const NIVEAUX_LANGUE = { notions: 'Notions', courant: 'Courant', maternelle: 'Langue maternelle' };
const VISIBILITES = {
  membres: ['Tout le monde', 'Gratuit · tous les membres et les recruteurs voient votre dossier, et vous apparaissez dans le Carnet de références.'],
  recruteurs: ['Recruteurs seulement', 'Gratuit · seuls les recruteurs validés voient votre dossier.'],
  cache: ['Moi uniquement', 'Personne d\'autre que vous ne voit votre dossier ; vous n\'apparaissez pas dans le Carnet.']
};
// ---------- Formules : visibilité du dossier et accès recruteur (soutien aux concepteurs, en francs congolais) ----------
const FORMULES_PRO = {
  dossier_recruteurs_trimestre: { genre: 'dossier_recruteurs', libelle: 'Dossier visible par les recruteurs', duree: '3 mois' },
  dossier_recruteurs_annee: { genre: 'dossier_recruteurs', libelle: 'Dossier visible par les recruteurs', duree: '1 an' },
  dossier_public_trimestre: { genre: 'dossier_public', libelle: 'Dossier visible par tout le monde', duree: '3 mois' },
  dossier_public_annee: { genre: 'dossier_public', libelle: 'Dossier visible par tout le monde', duree: '1 an' },
  recruteur_semaine: { genre: 'recruteur', libelle: 'Accès recruteur aux dossiers', duree: '1 semaine' },
  recruteur_mois: { genre: 'recruteur', libelle: 'Accès recruteur aux dossiers', duree: '1 mois' }
};
const PRIX_DEFAUT_FC = { dossier_recruteurs_trimestre: 4875, dossier_recruteurs_annee: 12000, dossier_public_trimestre: 8315, dossier_public_annee: 21160, recruteur_semaine: 11000, recruteur_mois: 30000 };
const fc = (n) => `${Number(n).toLocaleString('fr-FR')} FC`;
const prixPro = (cle) => etat.tarifs?.[cle]?.montant ?? PRIX_DEFAUT_FC[cle];
async function mesFormules() {
  const { data } = await sb.from('abonnements_pro').select('*').eq('profil_id', etat.session.user.id).order('cree_le', { ascending: false });
  const liste = data || [];
  const maintenant = new Date();
  const fin = (genre) => liste.filter((a) => a.statut === 'actif' && new Date(a.fin) > maintenant && FORMULES_PRO[a.formule]?.genre === genre)
    .reduce((m, a) => (!m || new Date(a.fin) > new Date(m) ? a.fin : m), null);
  return { liste, dossierPublic: fin('dossier_public'), dossierRecruteurs: fin('dossier_recruteurs'), recruteur: fin('recruteur'),
    demandes: liste.filter((a) => a.statut === 'demande') };
}
function modaleFormule(genres, titre = 'Choisir une formule') {
  if (MODE_PLAY) return achatIndisponible();
  const cles = Object.keys(FORMULES_PRO).filter((k) => genres.includes(FORMULES_PRO[k].genre));
  ouvrirModale(`
    <h2 style="margin-top:0">${esc(titre)}</h2>
    <p class="doux petit">Votre soutien aide les concepteurs à faire vivre MongongoWay.</p>
    <div class="choix-categories">${cles.map((k, i) => `<label><input type="radio" name="formule" value="${k}" ${i === 0 ? 'checked' : ''}><span><b>${esc(FORMULES_PRO[k].libelle)} · ${FORMULES_PRO[k].duree}</b><span>${fc(prixPro(k))}</span></span></label>`).join('')}</div>
    <label for="tel-formule">Votre numéro Mobile Money</label>
    <input id="tel-formule" type="tel" inputmode="tel" maxlength="20" value="${esc((etat.profil?.telephone || '').replace('+243', '0'))}">
    <p class="doux petit">L'administrateur vous contacte pour le paiement Mobile Money. Dès réception, votre formule est activée et vous recevez une notification.</p>
    <button class="btn plein" id="ok-formule">Envoyer ma demande</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $('#ok-formule').onclick = async () => {
    const b = $('#ok-formule'); b.disabled = true;
    const { error } = await sb.from('abonnements_pro').insert({ profil_id: etat.session.user.id, formule: $('input[name=formule]:checked').value, telephone_paiement: $('#tel-formule').value.trim() || null });
    if (error) { b.disabled = false; return erreur(error); }
    fermerModale(); toast('✓ Demande envoyée. L\'administrateur vous contactera pour le paiement.');
    if (location.hash.startsWith('#/formules')) vueFormules(); else if (location.hash.startsWith('#/pro')) vuePro(); else if (location.hash.startsWith('#/recruteur')) vueRecruteur(); else if (location.hash.startsWith('#/affaires')) router();
  };
}
async function vueFormules() {
  chargement();
  const f = await mesFormules();
  const etatLigne = (a) => a.statut === 'actif' && new Date(a.fin) > new Date() ? `<span class="badge publie">Active jusqu'au ${dateCourte(a.fin)}</span>`
    : a.statut === 'demande' ? '<span class="badge en_attente">En attente de paiement</span>'
    : a.statut === 'annule' ? '<span class="badge refuse">Annulée</span>' : `<span class="badge">Terminée le ${dateCourte(a.fin)}</span>`;
  vue.innerHTML = `
    <h1>Mes formules</h1>
    <div class="carte"><h3 style="margin-top:0">🎉 Tout est gratuit désormais</h3>
      <p>Votre dossier professionnel est visible par tous les membres, et l'accès recruteur est ouvert aux recruteurs validés, <b>sans formule à payer</b>.</p>
      <div class="boutons"><a class="btn petit" href="#/pro">Mon dossier professionnel</a>${MODE_PLAY ? '' : '<a class="btn secondaire petit" href="#/soutenir">💝 Soutenir les développeurs</a>'}</div></div>
    <h2>Historique</h2>
    <div class="liste liste-simple">${f.liste.map((a) => `<div class="ligne-formule"><div><b>${esc(FORMULES_PRO[a.formule]?.libelle || a.formule)} · ${FORMULES_PRO[a.formule]?.duree || ''}</b><div class="doux petit">${fc(a.montant)} · demandée le ${dateCourte(a.cree_le)}</div></div>
      <div class="droite-formule">${etatLigne(a)}${a.statut === 'demande' ? `<button class="lien-bouton petit" data-annuler-formule="${a.id}">Annuler</button>` : ''}</div></div>`).join('') || '<div class="vide petit">Aucune formule pour le moment.</div>'}</div>`;
  $$('[data-annuler-formule]').forEach((b) => b.onclick = async () => {
    const { error } = await sb.from('abonnements_pro').update({ statut: 'annule' }).eq('id', b.dataset.annulerFormule);
    if (error) return erreur(error);
    toast('Demande annulée.'); vueFormules();
  });
}
const moisAnnee = (d) => d ? new Date(d).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : '';
const periode = (x) => [moisAnnee(x.debut), x.en_cours ? 'aujourd\'hui' : moisAnnee(x.fin)].filter(Boolean).join(' – ');
async function urlFichierPro(path) {
  if (!path) return '';
  const { data } = await sb.storage.from('profils-pro').createSignedUrl(path, 3600);
  return data?.signedUrl || '';
}
async function monStatutRecruteur() {
  if (!etat.session) return null;
  const { data } = await sb.from('recruteurs').select('*').eq('profil_id', etat.session.user.id).maybeSingle();
  return data;
}
function lienExterne(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : 'https://' + s;
}

// ---------- Édition de MON profil professionnel ----------
async function vuePro() {
  chargement();
  const uid = etat.session.user.id;
  const [{ data: pp }, { data: exps }, { data: forms }, { data: comps }, { data: langs }, { data: recos }] = await Promise.all([
    sb.from('profils_pro').select('*').eq('profil_id', uid).maybeSingle(),
    sb.from('experiences').select('*').eq('profil_id', uid).order('en_cours', { ascending: false }).order('debut', { ascending: false, nullsFirst: false }),
    sb.from('formations').select('*').eq('profil_id', uid).order('annee', { ascending: false, nullsFirst: false }),
    sb.from('competences').select('*').eq('profil_id', uid).order('nom'),
    sb.from('langues').select('*').eq('profil_id', uid).order('langue'),
    sb.from('recommandations').select('*, profils!auteur_id(nom_complet)').eq('profil_id', uid).order('cree_le', { ascending: false })
  ]);
  const { data: acts } = await sb.from('activites_pro').select('*').eq('profil_id', uid).order('ordre').order('cree_le');
  const p = pp || { visibilite: 'membres', disponibilite: 'disponible', types_poste: [] };
  const photo = await urlFichierPro(p.photo_path);
  const [formules, { data: galeriePro }] = await Promise.all([mesFormules(), sb.from('photos_profil_pro').select('*').eq('profil_id', uid).order('ordre').order('cree_le')]);
  const urlsGalerie = {};
  if (galeriePro?.length) {
    const { data: liens } = await sb.storage.from('profils-pro').createSignedUrls(galeriePro.map((g) => g.chemin), 3600);
    (liens || []).forEach((l, i) => { urlsGalerie[galeriePro[i].id] = l?.signedUrl; });
  }
  const visibiliteActuelle = (VISIBILITES[p?.visibilite || 'membres'] || VISIBILITES.membres)[0];
  const ligneListe = (txt, sous, attrs) => `<div class="pro-ligne"><div style="flex:1;min-width:0"><b>${txt}</b>${sous ? `<div class="doux petit">${sous}</div>` : ''}</div>
      <button class="lien-bouton" ${attrs}-modif title="Modifier">✎</button><button class="lien-bouton" ${attrs}-suppr title="Supprimer" style="color:var(--rouge)">🗑</button></div>`;

  vue.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h1 style="margin:0">Mon profil professionnel</h1>
      ${pp ? `<a class="btn secondaire petit" href="#/cv/${uid}">👁 Voir comme un recruteur</a>` : ''}
    </div>
    <p class="doux">Présentez votre parcours pour être repéré par les recruteurs. Votre téléphone n'est jamais affiché : on vous contacte par la messagerie.</p>

    <form id="form-pro" class="carte">
      <h3 style="margin-top:0">Présentation</h3>
      <div class="pro-photo">
        <div class="avatar grand-avatar">${photo ? `<img src="${esc(photo)}" alt="">` : esc((etat.profil?.nom_complet || '?').charAt(0).toUpperCase())}</div>
        <label class="lien-photo">📷 ${photo ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" id="pro-photo" accept="image/*" class="cache"></label>
      </div>
      <label for="pro-titre">Titre (en une ligne)</label>
      <input id="pro-titre" maxlength="120" value="${esc(p.titre || '')}" placeholder="Ex. : Comptable · 5 ans d'expérience">
      <div class="deux-col">
        <div><label for="pro-ville">Ville</label><input id="pro-ville" maxlength="60" value="${esc(p.ville || '')}" placeholder="Ex. : Kinshasa"></div>
        <div><label for="pro-dispo">Disponibilité</label><select id="pro-dispo">${Object.entries(DISPOS).map(([k, v]) => `<option value="${k}" ${p.disponibilite === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <label>Type de poste recherché</label>
      <div class="cases">${TYPES_POSTE.map((t) => `<label class="case"><input type="checkbox" name="types" value="${t}" ${(p.types_poste || []).includes(t) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
      <label for="pro-resume">Résumé</label>
      <textarea id="pro-resume" rows="4" maxlength="1500" placeholder="Quelques lignes pour vous présenter : ce que vous savez faire, ce que vous recherchez.">${esc(p.resume || '')}</textarea>
      <label for="pro-permis">Permis de conduire (facultatif)</label>
      <input id="pro-permis" maxlength="40" value="${esc(p.permis || '')}" placeholder="Ex. : Catégorie B">
      <label>Liens (facultatif)</label>
      <input id="pro-linkedin" maxlength="200" value="${esc(p.lien_linkedin || '')}" placeholder="LinkedIn">
      <input id="pro-site" maxlength="200" value="${esc(p.lien_site || '')}" placeholder="Site ou portfolio" style="margin-top:8px">
      <input id="pro-youtube" maxlength="200" value="${esc(p.lien_youtube || '')}" placeholder="YouTube" style="margin-top:8px">
      <label>Qui peut voir mon dossier ?</label>
      <div class="bandeau-info petit">👁 Aujourd'hui : <b>${visibiliteActuelle}</b> · gratuit</div>
      <div class="choix-visibilite">${Object.entries(VISIBILITES).map(([k, [t, d]]) => `
        <label class="option-radio"><input type="radio" name="visi" value="${k}" ${(p.visibilite || 'membres') === k ? 'checked' : ''}><span><b>${t}</b><span class="doux petit">${d}</span></span></label>`).join('')}</div>
      <button class="btn plein" type="submit" style="margin-top:14px">${pp ? 'Enregistrer' : 'Créer mon profil professionnel'}</button>
    </form>

    <div id="sections-pro" class="${pp ? '' : 'grise'}">
      ${pp ? '' : '<p class="doux petit" style="text-align:center">Enregistrez d\'abord la présentation ci-dessus pour ajouter votre parcours.</p>'}
      <div class="carte" id="bloc-activites">
        <div class="titre-section"><h3>Mes activités et lieux d'exercice</h3><button class="btn petit secondaire" data-ajout="activite" ${(acts || []).length >= 10 ? 'disabled' : ''}>+ Ajouter</button></div>
        <p class="doux petit" style="margin-top:0">Ce que vous faites (couturier, maçon, comptable…) et où vous l'exercez. ${(p.visibilite || 'membres') !== 'cache' ? 'Vous apparaissez dans le <a href="#/affaires/carnet">carnet de références</a> de l\'espace Affaires.' : 'Votre dossier est en « Moi uniquement » : choisissez « Tout le monde » ci-dessous pour apparaître dans le <a href="#/affaires/carnet">carnet de références</a>.'}</p>
        ${(acts || []).map((x) => ligneListe('🛠 ' + esc(x.activite), lieuActivite(x) + (x.details ? ' · ' + esc(x.details) : '') + miniPhotos(x.photos), `data-act="${x.id}" data-a`)).join('') || '<p class="doux petit">Aucune activité pour le moment.</p>'}
      </div>
      <div class="carte">
        <div class="titre-section"><h3>Expériences</h3><button class="btn petit secondaire" data-ajout="experience">+ Ajouter</button></div>
        ${(exps || []).map((x) => ligneListe(esc(x.poste) + (x.employeur ? ` · ${esc(x.employeur)}` : ''), esc([periode(x), x.ville].filter(Boolean).join(' · ')) + miniPhotos(x.photos), `data-exp="${x.id}" data-a`)).join('') || '<p class="doux petit">Aucune expérience pour le moment.</p>'}
      </div>
      <div class="carte">
        <div class="titre-section"><h3>Formations et certificats</h3><button class="btn petit secondaire" data-ajout="formation">+ Ajouter</button></div>
        ${(forms || []).map((x) => ligneListe((x.genre === 'certificat' ? '📜 ' : '🎓 ') + esc(x.intitule), esc([x.etablissement, x.annee].filter(Boolean).join(' · ')), `data-form="${x.id}" data-a`)).join('') || '<p class="doux petit">Aucune formation pour le moment.</p>'}
      </div>
      <div class="carte">
        <h3 style="margin-top:0">Compétences</h3>
        <div class="puces">${(comps || []).map((c) => `<span class="puce">${esc(c.nom)} <small>${NIVEAUX_COMP[c.niveau]}</small><button data-suppr-comp="${c.id}" title="Retirer">×</button></span>`).join('') || '<span class="doux petit">Aucune compétence pour le moment.</span>'}</div>
        <form id="form-comp" class="ajout-ligne">
          <input id="comp-nom" maxlength="60" placeholder="Ex. : Excel, comptabilité, chant, conduite…" list="idees-comp" required>
          <datalist id="idees-comp">${['Excel', 'Word', 'Comptabilité', 'Gestion de projet', 'Secrétariat', 'Informatique', 'Vente', 'Marketing', 'Chant', 'Piano', 'Guitare', 'Batterie', 'Sonorisation', 'Photographie', 'Montage vidéo', 'Conduite', 'Enseignement', 'Couture', 'Cuisine', 'Électricité', 'Maçonnerie'].map((x) => `<option value="${x}">`).join('')}</datalist>
          <select id="comp-niveau">${Object.entries(NIVEAUX_COMP).map(([k, v]) => `<option value="${k}" ${k === 'intermediaire' ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">Langues</h3>
        <div class="puces">${(langs || []).map((l) => `<span class="puce">${esc(l.langue)} <small>${NIVEAUX_LANGUE[l.niveau]}</small><button data-suppr-langue="${l.id}" title="Retirer">×</button></span>`).join('') || '<span class="doux petit">Aucune langue pour le moment.</span>'}</div>
        <form id="form-langue" class="ajout-ligne">
          <input id="langue-nom" maxlength="40" placeholder="Ex. : Lingala, Français, Anglais, Swahili" list="idees-langue" required>
          <datalist id="idees-langue">${['Lingala', 'Français', 'Anglais', 'Swahili', 'Kikongo', 'Tshiluba', 'Portugais', 'Espagnol'].map((x) => `<option value="${x}">`).join('')}</datalist>
          <select id="langue-niveau">${Object.entries(NIVEAUX_LANGUE).map(([k, v]) => `<option value="${k}" ${k === 'courant' ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
      <div class="carte">
        <div class="titre-section"><h3>Photos d'illustration</h3><label class="btn petit secondaire ${(galeriePro || []).length >= 8 ? 'cache' : ''}">+ Ajouter<input type="file" id="galerie-pro" accept="image/*" multiple class="cache"></label></div>
        <p class="doux petit" style="margin-top:0">Montrez votre travail : réalisations, chantiers, prestations, ateliers… (8 photos au maximum).</p>
        <div class="galerie-pro">${(galeriePro || []).map((g) => `<figure><img src="${esc(urlsGalerie[g.id] || '')}" alt="" data-voir-galerie="${g.id}"><figcaption class="${g.legende ? '' : 'doux'}" data-legende-galerie="${g.id}" title="Modifier la légende">${g.legende ? esc(g.legende) : '+ légende'}</figcaption><button data-suppr-galerie="${g.id}" title="Retirer">×</button></figure>`).join('') || '<span class="doux petit">Aucune photo pour le moment.</span>'}</div>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">CV en PDF</h3>
        ${p.cv_path ? `<p>📄 Un CV est joint à votre profil.</p><div class="boutons"><button class="btn secondaire petit" id="voir-cv">Ouvrir</button><button class="btn danger petit" id="suppr-cv">Retirer</button></div>` : '<p class="doux petit">Facultatif : joignez votre CV complet (PDF, 5 Mo maximum).</p>'}
        <label class="btn secondaire petit" style="display:inline-block;margin-top:8px">${p.cv_path ? 'Remplacer le CV' : '+ Joindre mon CV (PDF)'}<input type="file" id="cv-fichier" accept="application/pdf,.pdf" class="cache"></label>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">Recommandations reçues</h3>
        ${(recos || []).map((r) => `<div class="reco"><p>« ${texteRiche(r.texte)} »</p><div class="doux petit">— ${esc(r.profils?.nom_complet || 'Membre')}, ${dateCourte(r.cree_le)} <button class="lien-bouton" data-suppr-reco="${r.id}" style="color:var(--rouge)">Retirer</button></div></div>`).join('')
          || '<p class="doux petit">Aucune recommandation pour le moment. Les membres qui voient votre profil peuvent vous recommander.</p>'}
      </div>
    </div>`;

  const assurerProfil = async () => {
    const { error } = await sb.from('profils_pro').upsert({ profil_id: uid }, { onConflict: 'profil_id', ignoreDuplicates: true });
    if (error) throw error;
  };

  // Présentation
  $('#form-pro').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter; b.disabled = true;
    const donnees = {
      profil_id: uid, titre: $('#pro-titre').value.trim() || null, ville: $('#pro-ville').value.trim() || null,
      disponibilite: $('#pro-dispo').value, types_poste: $$('[name=types]:checked').map((x) => x.value),
      resume: $('#pro-resume').value.trim() || null, permis: $('#pro-permis').value.trim() || null,
      lien_linkedin: $('#pro-linkedin').value.trim() || null, lien_site: $('#pro-site').value.trim() || null, lien_youtube: $('#pro-youtube').value.trim() || null,
      visibilite: ($('[name=visi]:checked') || {}).value || 'membres'
    };
    const { error } = await sb.from('profils_pro').upsert(donnees, { onConflict: 'profil_id' });
    b.disabled = false;
    if (error) return erreur(error);
    toast(pp ? 'Profil enregistré.' : 'Profil professionnel créé. Ajoutez maintenant votre parcours.');
    await vuePro();
  };
  // Photo
  $('#pro-photo').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const img = await preparerPhoto(f);
      await assurerProfil();
      const chemin = `${uid}/photo-${Date.now()}.jpg`;
      const { error } = await sb.storage.from('profils-pro').upload(chemin, img, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
      const ancien = p.photo_path;
      const { error: e2 } = await sb.from('profils_pro').update({ photo_path: chemin }).eq('profil_id', uid);
      if (e2) throw e2;
      if (ancien) sb.storage.from('profils-pro').remove([ancien]);
      toast('Photo enregistrée.'); vuePro();
    } catch (err) { erreur(err); }
  };
  // Photos d'illustration
  $('#galerie-pro')?.addEventListener('change', async (e) => {
    const fichiers = [...e.target.files].slice(0, 8 - (galeriePro || []).length); e.target.value = '';
    if (!fichiers.length) return;
    try {
      await assurerProfil();
      let i = 0;
      for (const f of fichiers) {
        i++; toast(`Envoi de la photo ${i}/${fichiers.length}…`);
        const img = await preparerPhoto(f);
        const chemin = `${uid}/galerie-${Date.now()}-${i}.jpg`;
        const { error } = await sb.storage.from('profils-pro').upload(chemin, img, { contentType: 'image/jpeg' });
        if (error) throw error;
        const { error: e2 } = await sb.from('photos_profil_pro').insert({ profil_id: uid, chemin, ordre: (galeriePro || []).length + i });
        if (e2) { sb.storage.from('profils-pro').remove([chemin]); throw e2; }
      }
      toast('✓ Photos ajoutées.'); vuePro();
    } catch (err) { erreur(err); vuePro(); }
  });
  $$('[data-suppr-galerie]').forEach((b) => b.onclick = async () => {
    const g = galeriePro.find((x) => x.id === b.dataset.supprGalerie);
    const { error } = await sb.from('photos_profil_pro').delete().eq('id', g.id);
    if (error) return erreur(error);
    sb.storage.from('profils-pro').remove([g.chemin]); vuePro();
  });
  $$('[data-legende-galerie]').forEach((x) => x.onclick = () => {
    const g = galeriePro.find((y) => y.id === x.dataset.legendeGalerie);
    ouvrirModale(`<h2 style="margin-top:0">Légende de la photo</h2><input id="leg-galerie" maxlength="120" value="${esc(g.legende || '')}" placeholder="Ex. : Chantier de Limete, 2025"><button class="btn plein" id="ok-leg">Enregistrer</button>`);
    $('#ok-leg').onclick = async () => {
      const { error } = await sb.from('photos_profil_pro').update({ legende: $('#leg-galerie').value.trim() || null }).eq('id', g.id);
      if (error) return erreur(error);
      fermerModale(); vuePro();
    };
  });
  $$('[data-voir-galerie]').forEach((im) => im.onclick = () => visionneuse(galeriePro.map((g) => urlsGalerie[g.id]).filter(Boolean), galeriePro.findIndex((g) => g.id === im.dataset.voirGalerie)));
  // CV PDF
  $('#cv-fichier').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) return toast('Le CV dépasse 5 Mo.', true);
    try {
      const donneesPdf = new Blob([await f.arrayBuffer()], { type: 'application/pdf' });
      await assurerProfil();
      const chemin = `${uid}/cv-${Date.now()}.pdf`;
      toast('Envoi du CV…');
      const { error } = await sb.storage.from('profils-pro').upload(chemin, donneesPdf, { contentType: 'application/pdf', upsert: true });
      if (error) throw error;
      const ancien = p.cv_path;
      const { error: e2 } = await sb.from('profils_pro').update({ cv_path: chemin }).eq('profil_id', uid);
      if (e2) throw e2;
      if (ancien) sb.storage.from('profils-pro').remove([ancien]);
      toast('CV joint à votre profil.'); vuePro();
    } catch (err) { erreur(err); }
  };
  $('#voir-cv')?.addEventListener('click', async () => { const u = await urlFichierPro(p.cv_path); if (u) window.open(u, '_blank'); });
  $('#suppr-cv')?.addEventListener('click', async () => {
    await sb.from('profils_pro').update({ cv_path: null }).eq('profil_id', uid);
    sb.storage.from('profils-pro').remove([p.cv_path]);
    toast('CV retiré.'); vuePro();
  });

  // Expériences et formations : fenêtre d'ajout / modification
  const formExperience = (x = {}) => {
    ouvrirModale(`<h2 style="margin-top:0">${x.id ? 'Modifier' : 'Ajouter'} une expérience</h2>
      <form id="f-exp">
        <label for="x-poste">Poste</label><input id="x-poste" required maxlength="120" value="${esc(x.poste || '')}" placeholder="Ex. : Assistant comptable">
        <label for="x-emp">Employeur</label><input id="x-emp" maxlength="120" value="${esc(x.employeur || '')}">
        <label for="x-ville">Ville</label><input id="x-ville" maxlength="60" value="${esc(x.ville || '')}">
        <div class="deux-col">
          <div><label for="x-debut">Début</label><input id="x-debut" type="month" value="${x.debut ? String(x.debut).slice(0, 7) : ''}"></div>
          <div><label for="x-fin">Fin</label><input id="x-fin" type="month" value="${x.fin ? String(x.fin).slice(0, 7) : ''}" ${x.en_cours ? 'disabled' : ''}></div>
        </div>
        <label class="case" style="margin-top:8px"><input type="checkbox" id="x-encours" ${x.en_cours ? 'checked' : ''}> J'occupe toujours ce poste</label>
        <label for="x-missions">Missions principales</label><textarea id="x-missions" rows="4" maxlength="1500">${esc(x.missions || '')}</textarea>
        ${zonePhotos('x-photos')}
        <button class="btn plein" type="submit" id="ok-exp" style="margin-top:12px">Enregistrer</button>
      </form>`);
    const zp = brancherZonePhotos('x-photos', x.photos);
    $('#x-encours').onchange = (e) => { $('#x-fin').disabled = e.target.checked; };
    $('#f-exp').onsubmit = async (e) => {
      e.preventDefault();
      const b = $('#ok-exp'); b.disabled = true;
      let r = null;
      try {
        await assurerProfil();
        r = await zp.envoyer(b, 'experience-');
        const d = { profil_id: uid, photos: r.photos, poste: $('#x-poste').value.trim(), employeur: $('#x-emp').value.trim() || null, ville: $('#x-ville').value.trim() || null,
          debut: $('#x-debut').value ? $('#x-debut').value + '-01' : null, en_cours: $('#x-encours').checked,
          fin: !$('#x-encours').checked && $('#x-fin').value ? $('#x-fin').value + '-01' : null, missions: $('#x-missions').value.trim() || null };
        const { error } = x.id ? await sb.from('experiences').update(d).eq('id', x.id) : await sb.from('experiences').insert(d);
        if (error) throw error;
        if (r.retirees.length) sb.storage.from('publications').remove(r.retirees);
        fermerModale(); toast('Expérience enregistrée.'); vuePro();
      } catch (err) { if (r?.neuves.length) sb.storage.from('publications').remove(r.neuves); b.disabled = false; b.textContent = 'Enregistrer'; erreur(err); }
    };
  };
  const formFormation = (x = {}) => {
    ouvrirModale(`<h2 style="margin-top:0">${x.id ? 'Modifier' : 'Ajouter'} une formation</h2>
      <form id="f-form">
        <label>Type</label>
        <div class="cases"><label class="case"><input type="radio" name="genre" value="diplome" ${x.genre !== 'certificat' ? 'checked' : ''}> Diplôme</label>
        <label class="case"><input type="radio" name="genre" value="certificat" ${x.genre === 'certificat' ? 'checked' : ''}> Certificat / formation courte</label></div>
        <label for="y-intitule">Intitulé</label><input id="y-intitule" required maxlength="160" value="${esc(x.intitule || '')}" placeholder="Ex. : Licence en bases de données">
        <label for="y-etab">Établissement ou organisme</label><input id="y-etab" maxlength="120" value="${esc(x.etablissement || '')}" placeholder="Ex. : ISIPA">
        <label for="y-annee">Année</label><input id="y-annee" type="number" min="1950" max="2100" value="${x.annee || ''}" placeholder="Ex. : 2016">
        <button class="btn plein" type="submit" style="margin-top:12px">Enregistrer</button>
      </form>`);
    $('#f-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await assurerProfil();
        const d = { profil_id: uid, genre: $('[name=genre]:checked').value, intitule: $('#y-intitule').value.trim(),
          etablissement: $('#y-etab').value.trim() || null, annee: $('#y-annee').value ? Number($('#y-annee').value) : null };
        const { error } = x.id ? await sb.from('formations').update(d).eq('id', x.id) : await sb.from('formations').insert(d);
        if (error) throw error;
        fermerModale(); toast('Formation enregistrée.'); vuePro();
      } catch (err) { erreur(err); }
    };
  };
  // Activité : le lieu de la première activité est proposé par défaut (modifiable)
  const formActivite = (x = null) => {
    const defaut = x || (acts || [])[0] || { province: 'Kinshasa' };
    ouvrirModale(`<h2 style="margin-top:0">${x ? 'Modifier l\'activité' : 'Ajouter une activité'}</h2>
      <label for="ac-nom">Activité ou métier</label>
      <input id="ac-nom" maxlength="80" value="${esc(x?.activite || '')}" placeholder="Ex. : Couturier, Maçon, Coiffeuse, Comptable…">
      <label for="ac-details">Précisions (facultatif)</label>
      <input id="ac-details" maxlength="300" value="${esc(x?.details || '')}" placeholder="Ex. : Robes, pagnes et retouches · Travaux de finition">
      ${zonePhotos('ac-photos')}
      <h3 style="margin:16px 0 0">Lieu de l'activité</h3>
      ${!x && (acts || []).length ? '<p class="doux petit" style="margin:4px 0 0">Repris de votre première activité : modifiez-le si cette activité s\'exerce ailleurs.</p>' : ''}
      <label for="ac-province">Province</label>
      <select id="ac-province">${PROVINCES_RDC.map((pv) => `<option ${pv === (defaut.province || 'Kinshasa') ? 'selected' : ''}>${pv}</option>`).join('')}</select>
      <label for="ac-commune">Commune (ou ville / territoire)</label>
      <input id="ac-commune" list="ac-communes" maxlength="80" value="${esc(defaut.commune || '')}" placeholder="Ex. : Ngaliema">
      <datalist id="ac-communes">${COMMUNES_KINSHASA.map((c) => `<option value="${c}">`).join('')}</datalist>
      <label for="ac-quartier">Quartier</label>
      <input id="ac-quartier" maxlength="80" value="${esc(defaut.quartier || '')}" placeholder="Ex. : Kinsuka Pêcheur">
      <button class="btn plein" id="ok-act" style="margin-top:14px">Enregistrer</button>
      <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    const zp = brancherZonePhotos('ac-photos', x?.photos);
    $('#ac-province').onchange = () => { $('#ac-communes').innerHTML = $('#ac-province').value === 'Kinshasa' ? COMMUNES_KINSHASA.map((c) => `<option value="${c}">`).join('') : ''; };
    $('#ok-act').onclick = async () => {
      const activite = $('#ac-nom').value.trim().replace(/\s+/g, ' ');
      if (activite.length < 2) return toast('Indiquez votre activité.', true);
      if (!$('#ac-commune').value.trim()) return toast('Indiquez la commune (ou la ville) de votre activité.', true);
      const d = { profil_id: uid, activite: activite.charAt(0).toUpperCase() + activite.slice(1), details: $('#ac-details').value.trim() || null,
        province: $('#ac-province').value, commune: $('#ac-commune').value.trim(), quartier: $('#ac-quartier').value.trim() || null };
      const b = $('#ok-act'); b.disabled = true;
      let r = null;
      try {
        await assurerProfil();
        r = await zp.envoyer(b, 'activite-'); d.photos = r.photos;
        const { error } = x ? await sb.from('activites_pro').update({ ...d, modifie_le: new Date().toISOString() }).eq('id', x.id)
          : await sb.from('activites_pro').insert({ ...d, ordre: (acts || []).length });
        if (error) throw error;
        if (r.retirees.length) sb.storage.from('publications').remove(r.retirees);
        fermerModale(); toast(x ? 'Activité modifiée.' : '✓ Activité ajoutée.'); vuePro();
      } catch (err) { if (r?.neuves.length) sb.storage.from('publications').remove(r.neuves); b.disabled = false; b.textContent = 'Enregistrer'; erreur(err); }
    };
  };
  const confirmerSuppression = (quoi, action) => {
    ouvrirModale(`<h2 style="margin-top:0">Supprimer ${quoi} ?</h2>
      <button class="btn danger plein" id="ok-suppr">Supprimer</button><button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#ok-suppr').onclick = async () => { const { error } = await action(); if (error) return erreur(error); fermerModale(); vuePro(); };
  };

  $('#sections-pro').onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-ajout="experience"]')) return formExperience();
    if (t.closest('[data-ajout="formation"]')) return formFormation();
    if (t.closest('[data-ajout="activite"]')) return formActivite();
    const act = t.closest('[data-act]');
    if (act) {
      const x = acts.find((y) => y.id === act.dataset.act);
      if (t.closest('[data-a-modif]')) return formActivite(x);
      if (t.closest('[data-a-suppr]')) return confirmerSuppression('cette activité', () => sb.from('activites_pro').delete().eq('id', x.id));
    }
    const exp = t.closest('[data-exp]'), frm = t.closest('[data-form]');
    if (exp) {
      const x = exps.find((y) => y.id === exp.dataset.exp);
      if (t.closest('[data-a-modif]')) return formExperience(x);
      if (t.closest('[data-a-suppr]')) return confirmerSuppression('cette expérience', () => sb.from('experiences').delete().eq('id', x.id));
    }
    if (frm) {
      const x = forms.find((y) => y.id === frm.dataset.form);
      if (t.closest('[data-a-modif]')) return formFormation(x);
      if (t.closest('[data-a-suppr]')) return confirmerSuppression('cette formation', () => sb.from('formations').delete().eq('id', x.id));
    }
    const sc = t.closest('[data-suppr-comp]'), sl = t.closest('[data-suppr-langue]'), sr = t.closest('[data-suppr-reco]');
    if (sc) { await sb.from('competences').delete().eq('id', sc.dataset.supprComp); return vuePro(); }
    if (sl) { await sb.from('langues').delete().eq('id', sl.dataset.supprLangue); return vuePro(); }
    if (sr) return confirmerSuppression('cette recommandation', () => sb.from('recommandations').delete().eq('id', sr.dataset.supprReco));
  };
  $('#form-comp').onsubmit = async (e) => {
    e.preventDefault();
    const nom = $('#comp-nom').value.trim(); if (!nom) return;
    try {
      await assurerProfil();
      const { error } = await sb.from('competences').upsert({ profil_id: uid, nom: nom.charAt(0).toUpperCase() + nom.slice(1), niveau: $('#comp-niveau').value }, { onConflict: 'profil_id,nom' });
      if (error) throw error;
      vuePro();
    } catch (err) { erreur(err); }
  };
  $('#form-langue').onsubmit = async (e) => {
    e.preventDefault();
    const l = $('#langue-nom').value.trim(); if (!l) return;
    try {
      await assurerProfil();
      const { error } = await sb.from('langues').upsert({ profil_id: uid, langue: l.charAt(0).toUpperCase() + l.slice(1), niveau: $('#langue-niveau').value }, { onConflict: 'profil_id,langue' });
      if (error) throw error;
      vuePro();
    } catch (err) { erreur(err); }
  };
}

// ---------- Vue « CV » d'un membre (ce que voit un recruteur) ----------
// 📥 Télécharger un CV : on le demande au propriétaire ; s'il accorde, un seul téléchargement est possible
async function brancherTelechargementCv(id, uid, nom, cvPath) {
  if (id !== uid) {
    const z = $('#zone-dl-cv'); if (!z) return;
    const { data: d } = await sb.from('demandes_cv').select('*').eq('cv_profil_id', id).eq('demandeur_id', uid).order('cree_le', { ascending: false }).limit(1).maybeSingle();
    const dessiner = (dem) => {
      z.innerHTML = dem?.statut === 'accordee' ? '<button class="btn secondaire" id="lire-cv">📄 Lire le CV</button><button class="btn" id="dl-cv">⬇ Télécharger le CV</button>'
        : dem?.statut === 'en_attente' ? '<button class="btn secondaire" disabled>⏳ Demande envoyée</button>'
        : `<button class="btn secondaire" id="demander-cv">📥 Demander à télécharger</button>${dem?.statut === 'telechargee' ? '<span class="doux petit" style="align-self:center">✓ déjà téléchargé une fois</span>' : dem?.statut === 'refusee' ? '<span class="doux petit" style="align-self:center">demande précédente refusée</span>' : ''}`;
      $('#demander-cv')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        const { data: n, error } = await sb.from('demandes_cv').insert({ cv_profil_id: id, demandeur_id: uid }).select('*').single();
        if (error) { e.currentTarget.disabled = false; return error.code === '23505' ? toast('Vous avez déjà une demande en cours.') : erreur(error); }
        toast(`📥 Demande envoyée à ${nom}. Vous serez prévenu de sa réponse.`); dessiner(n);
      });
      $('#lire-cv')?.addEventListener('click', async () => { const u = await urlFichierPro(cvPath); if (u) window.open(u, '_blank'); else toast('CV indisponible.', true); });
      $('#dl-cv')?.addEventListener('click', async (e) => {
        const b = e.currentTarget; b.disabled = true; b.textContent = 'Téléchargement…';
        try {
          const u = await urlFichierPro(cvPath);
          if (!u) throw new Error('CV indisponible.');
          const r = await fetch(u); if (!r.ok) throw new Error('Le téléchargement a échoué. Réessayez.');
          const blob = await r.blob();
          const { data: ok, error } = await sb.rpc('marquer_cv_telecharge', { p_id: dem.id });
          if (error) throw error;
          if (!ok) throw new Error('Cette autorisation a déjà été utilisée.');
          // enregistrement dans les Téléchargements du téléphone
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
          a.download = `CV-${(nom || 'membre').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-')}.pdf`;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          toast('✓ CV téléchargé : retrouvez-le dans les Téléchargements de votre téléphone.');
          dessiner({ ...dem, statut: 'telechargee' });
        } catch (err) { b.disabled = false; b.textContent = '⬇ Télécharger le CV'; erreur(err); }
      });
    };
    dessiner(d);
    return;
  }
  // Propriétaire : demandes reçues
  const z = $('#demandes-cv'); if (!z) return;
  const charger = async () => {
    const { data } = await sb.from('demandes_cv').select('*, profils!demandeur_id(nom_complet, photo_path)').eq('cv_profil_id', uid).order('cree_le', { ascending: false }).limit(30);
    const l = data || [], att = l.filter((x) => x.statut === 'en_attente'), autres = l.filter((x) => x.statut !== 'en_attente');
    const etiquette = { accordee: '✅ accordée', refusee: '❌ refusée', telechargee: '⬇ téléchargé' };
    z.innerHTML = l.length ? `<div class="carte"><h3 style="margin-top:0">📥 Demandes de téléchargement ${att.length ? `<span class="badge en_attente">${att.length}</span>` : ''}</h3>
      ${att.map((x) => `<div class="ligne-priorite">${avatar(x.profils?.nom_complet, x.profils?.photo_path, undefined, x.demandeur_id)}<a href="#/membre/${x.demandeur_id}" style="flex:1;min-width:0"><b>${esc(x.profils?.nom_complet || 'Membre')}</b><div class="doux petit">${momentPrecis(x.cree_le)}</div></a>
        <button class="btn petit" data-accorder="${x.id}">Accorder</button><button class="lien-bouton petit" data-refuser="${x.id}" style="color:var(--rouge)">Refuser</button></div>`).join('')}
      ${autres.length ? `<details style="margin-top:6px"><summary class="doux petit">Historique (${autres.length})</summary>${autres.map((x) => `<div class="doux petit" style="padding:4px 0">${esc(x.profils?.nom_complet || 'Membre')} · ${etiquette[x.statut] || x.statut} · ${momentPrecis(x.decide_le || x.cree_le)}</div>`).join('')}</details>` : ''}
      <p class="doux petit" style="margin:6px 0 0">Une autorisation permet un seul téléchargement.</p></div>` : '';
    $$('[data-accorder],[data-refuser]', z).forEach((b) => b.onclick = async () => {
      const oui = !!b.dataset.accorder;
      const { error } = await sb.rpc('repondre_demande_cv', { p_id: b.dataset.accorder || b.dataset.refuser, p_accord: oui });
      if (error) return erreur(error);
      toast(oui ? '✅ Téléchargement accordé : le membre est prévenu.' : 'Demande refusée.'); charger();
    });
  };
  charger();
}
async function vueCv(id) {
  chargement();
  const uid = etat.session.user.id;
  const [{ data: pp, error }, { data: prof }, { data: exps }, { data: forms }, { data: comps }, { data: langs }, { data: recos }, { data: art }] = await Promise.all([
    sb.from('profils_pro').select('*').eq('profil_id', id).maybeSingle(),
    sb.from('profils').select('id, nom_complet').eq('id', id).maybeSingle(),
    sb.from('experiences').select('*').eq('profil_id', id).order('en_cours', { ascending: false }).order('debut', { ascending: false, nullsFirst: false }),
    sb.from('formations').select('*').eq('profil_id', id).order('annee', { ascending: false, nullsFirst: false }),
    sb.from('competences').select('*').eq('profil_id', id).order('nom'),
    sb.from('langues').select('*').eq('profil_id', id).order('langue'),
    sb.from('recommandations').select('*, profils!auteur_id(nom_complet)').eq('profil_id', id).order('cree_le', { ascending: false }),
    sb.from('artistes').select('id, nom_scene, titres(id, titre, nb_ecoutes, statut)').eq('profil_id', id).eq('statut', 'valide').maybeSingle()
  ]);
  const [{ data: galeriePro }, { data: actsCv }] = await Promise.all([
    sb.from('photos_profil_pro').select('*').eq('profil_id', id).order('ordre').order('cree_le'),
    sb.from('activites_pro').select('*').eq('profil_id', id).order('ordre').order('cree_le')]);
  const urlsGalerie = [];
  if (galeriePro?.length) {
    const { data: liens } = await sb.storage.from('profils-pro').createSignedUrls(galeriePro.map((g) => g.chemin), 3600);
    (liens || []).forEach((l, i) => { if (l?.signedUrl) urlsGalerie.push({ url: l.signedUrl, legende: galeriePro[i].legende }); });
  }
  if (error) throw error;
  if (!pp) {
    vue.innerHTML = `<div class="vide"><span class="grand">🔒</span>${id === uid ? 'Vous n\'avez pas encore de profil professionnel.<br><a class="btn" href="#/pro" style="margin-top:12px">Créer mon profil</a>' : 'Ce profil professionnel n\'est pas visible pour vous.'}</div>`;
    return;
  }
  const nom = prof?.nom_complet || 'Membre';
  const photo = await urlFichierPro(pp.photo_path);
  const titresArt = (art?.titres || []).filter((t) => t.statut === 'publie');
  const dejaRecommande = (recos || []).some((r) => r.auteur_id === uid);
  const liens = [['LinkedIn', pp.lien_linkedin], ['Site / portfolio', pp.lien_site], ['YouTube', pp.lien_youtube]].filter(([, u]) => u);

  vue.innerHTML = `
    ${id === uid ? `<div class="bandeau-info">👁 Voici votre profil tel que le voient les autres (${VISIBILITES[pp.visibilite][0].toLowerCase()}). <a href="#/pro">Modifier</a></div>` : ''}
    <div class="cv-tete carte">
      <div class="avatar grand-avatar">${photo ? `<img src="${esc(photo)}" alt="">` : esc(nom.charAt(0).toUpperCase())}</div>
      <div style="flex:1;min-width:0">
        <h1 style="margin:0">${esc(nom)}</h1>
        ${pp.titre ? `<div class="cv-titre">${esc(pp.titre)}</div>` : ''}
        <div class="doux petit">${[pp.ville ? '📍 ' + esc(pp.ville) : '', pp.permis ? '🚗 Permis ' + esc(pp.permis) : ''].filter(Boolean).join(' · ')}</div>
        <div class="puces" style="margin-top:8px"><span class="dispo dispo-${pp.disponibilite}">${DISPOS[pp.disponibilite]}</span>${(pp.types_poste || []).map((t) => `<span class="badge">${esc(t)}</span>`).join('')}</div>
      </div>
    </div>
    ${id !== uid ? `<div class="actions" style="justify-content:flex-start">
      <a class="btn" href="#/messages/${id}/dossier/-">✉ Contacter</a>
      ${pp.cv_path ? `${estAdmin() || estModerateur() ? '<button class="btn secondaire" id="ouvrir-cv">📄 CV en PDF</button>' : ''}<span id="zone-dl-cv"></span>` : ''}
      ${!dejaRecommande ? '<button class="btn secondaire" id="recommander">👍 Recommander</button>' : ''}
    </div>` : pp.cv_path ? '<div class="actions" style="justify-content:flex-start"><button class="btn secondaire" id="ouvrir-cv">📄 CV en PDF</button></div><div id="demandes-cv"></div>' : ''}
    ${pp.resume ? `<div class="carte"><h3 style="margin-top:0">Présentation</h3><p style="margin:0">${texteRiche(pp.resume)}</p></div>` : ''}
    ${actsCv?.length ? `<div class="carte"><h3 style="margin-top:0">Activités</h3>${actsCv.map((a) => `<div class="cv-element"><b>🛠 ${esc(a.activite)}</b>${a.details ? ` <span class="doux petit">· ${esc(a.details)}</span>` : ''}<div class="doux petit">📍 ${lieuActivite(a)}</div>${miniPhotos(a.photos)}</div>`).join('')}</div>` : ''}
    ${urlsGalerie.length ? `<div class="carte"><h3 style="margin-top:0">En images</h3><div class="galerie-pro lecture">${urlsGalerie.map((g, i) => `<figure><img src="${esc(g.url)}" alt="" data-galerie-i="${i}">${g.legende ? `<figcaption>${esc(g.legende)}</figcaption>` : ''}</figure>`).join('')}</div></div>` : ''}
    <div class="deux-col-cv">
      <div>
        ${exps?.length ? `<div class="carte"><h3 style="margin-top:0">Expériences</h3>${exps.map((x) => `
          <div class="cv-element"><b>${esc(x.poste)}</b>${x.employeur ? ` · ${esc(x.employeur)}` : ''}
            <div class="doux petit">${esc([periode(x), x.ville].filter(Boolean).join(' · '))}</div>
            ${x.missions ? `<p class="petit" style="margin:6px 0 0">${texteRiche(x.missions)}</p>` : ''}${miniPhotos(x.photos)}</div>`).join('')}</div>` : ''}
        ${forms?.length ? `<div class="carte"><h3 style="margin-top:0">Formations et certificats</h3>${forms.map((x) => `
          <div class="cv-element">${x.genre === 'certificat' ? '📜' : '🎓'} <b>${esc(x.intitule)}</b><div class="doux petit">${esc([x.etablissement, x.annee].filter(Boolean).join(' · '))}</div></div>`).join('')}</div>` : ''}
      </div>
      <div>
        ${comps?.length ? `<div class="carte"><h3 style="margin-top:0">Compétences</h3><div class="puces">${comps.map((c) => `<span class="puce niveau-${c.niveau}">${esc(c.nom)} <small>${NIVEAUX_COMP[c.niveau]}</small></span>`).join('')}</div></div>` : ''}
        ${langs?.length ? `<div class="carte"><h3 style="margin-top:0">Langues</h3>${langs.map((l) => `<div class="cv-element"><b>${esc(l.langue)}</b> <span class="doux petit">· ${NIVEAUX_LANGUE[l.niveau]}</span></div>`).join('')}</div>` : ''}
        ${titresArt.length ? `<div class="carte"><h3 style="margin-top:0">Réalisations sur MongongoWay</h3><div class="doux petit" style="margin-bottom:6px">Artiste : <a href="#/a/${art.id}">${esc(art.nom_scene)}</a></div>
          ${titresArt.map((t) => `<div class="cv-element">♪ <a href="#/titre/${t.id}">${esc(t.titre)}</a> <span class="doux petit">· ${t.nb_ecoutes} lecture${t.nb_ecoutes > 1 ? 's' : ''}</span></div>`).join('')}</div>` : ''}
        ${liens.length ? `<div class="carte"><h3 style="margin-top:0">Liens</h3>${liens.map(([n, u]) => `<div class="cv-element"><a href="${esc(lienExterne(u))}" target="_blank" rel="noopener noreferrer">${n} ↗</a></div>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="carte"><h3 style="margin-top:0">Recommandations</h3>
      ${(recos || []).map((r) => `<div class="reco"><p>« ${texteRiche(r.texte)} »</p><div class="doux petit">— <a href="#/membre/${r.auteur_id}">${esc(r.profils?.nom_complet || 'Membre')}</a>, ${dateCourte(r.cree_le)}</div></div>`).join('') || '<p class="doux petit">Aucune recommandation pour le moment.</p>'}
    </div>
    <p class="doux petit" style="text-align:center">Profil mis à jour le ${dateCourte(pp.mis_a_jour_le)}</p>`;

  $$('[data-galerie-i]').forEach((im) => im.onclick = () => visionneuse(urlsGalerie.map((g) => g.url), +im.dataset.galerieI));
  $('#ouvrir-cv')?.addEventListener('click', async () => { const u = await urlFichierPro(pp.cv_path); if (u) window.open(u, '_blank'); else toast('CV indisponible.', true); });
  if (pp.cv_path) brancherTelechargementCv(id, uid, nom, pp.cv_path);
  $('#recommander')?.addEventListener('click', () => {
    ouvrirModale(`<h2 style="margin-top:0">Recommander ${esc(nom)}</h2>
      <p class="doux petit">Dites en quelques lignes pourquoi vous recommandez cette personne (travail, qualités, sérieux…). Votre nom sera affiché.</p>
      <textarea id="reco-texte" rows="5" maxlength="800" placeholder="Ex. : J'ai travaillé avec … pendant deux ans : rigoureux, ponctuel et de confiance."></textarea>
      <button class="btn plein" id="ok-reco" style="margin-top:10px">Publier ma recommandation</button>`);
    $('#ok-reco').onclick = async () => {
      const texte = $('#reco-texte').value.trim();
      if (texte.length < 10) return toast('Écrivez au moins quelques mots (10 caractères).', true);
      const { error: e2 } = await sb.from('recommandations').insert({ profil_id: id, auteur_id: uid, texte });
      if (e2) return erreur(e2);
      fermerModale(); toast('Merci ! Votre recommandation est publiée.'); vueCv(id);
    };
  });
}

// ---------- Espace recruteur : demande, puis recherche de candidats ----------
async function vueRecruteur() {
  chargement();
  const demande = await monStatutRecruteur();
  if (estAdmin()) return rechercheCandidats(demande);
  if (demande?.statut === 'valide') return rechercheCandidats(demande);   // accès gratuit pour les recruteurs validés
  if (demande?.statut === 'en_attente') {
    vue.innerHTML = `<h1>Espace recruteur</h1>
      <div class="carte"><h3 style="margin-top:0">⏳ Demande en cours de validation</h3>
        <p>Votre demande pour <b>${esc(demande.entreprise)}</b> a été envoyée le ${dateCourte(demande.cree_le)}. L'administrateur va la vérifier ; vous aurez ensuite accès à la recherche de candidats.</p>
        <button class="btn secondaire petit" id="modif-demande">Modifier ma demande</button></div>`;
    $('#modif-demande').onclick = () => formulaireRecruteur(demande);
    return;
  }
  vue.innerHTML = `<h1>Espace recruteur</h1>
    ${demande?.statut === 'refuse' ? `<div class="carte" style="border-color:var(--rouge)"><b>Votre demande n'a pas été acceptée.</b>${demande.motif_refus ? `<p class="doux">Motif : ${esc(demande.motif_refus)}</p>` : ''}<p class="petit">Vous pouvez la corriger et la renvoyer.</p></div>` : ''}
    <p class="doux">Vous recrutez pour une entreprise, une église, une association ou un projet ? Après validation par l'administrateur, vous pourrez rechercher des candidats parmi les membres et les contacter par message.</p>
    <div id="zone-form-rec"></div>`;
  formulaireRecruteur(demande, $('#zone-form-rec'));
}
function formulaireRecruteur(d = {}, zone = null) {
  const html = `<form id="form-rec" class="carte">
      <h3 style="margin-top:0">${d?.entreprise ? 'Modifier ma demande' : 'Devenir recruteur'}</h3>
      <label for="r-ent">Entreprise ou organisation</label><input id="r-ent" required maxlength="120" value="${esc(d?.entreprise || '')}">
      <div class="deux-col">
        <div><label for="r-sect">Secteur d'activité</label><input id="r-sect" maxlength="80" value="${esc(d?.secteur || '')}" placeholder="Ex. : Banque, ONG, Musique"></div>
        <div><label for="r-ville">Ville</label><input id="r-ville" maxlength="60" value="${esc(d?.ville || '')}"></div>
      </div>
      <label for="r-site">Site web (facultatif)</label><input id="r-site" maxlength="200" value="${esc(d?.site_web || '')}">
      <label for="r-motif">Quels profils recherchez-vous ?</label><textarea id="r-motif" rows="3" maxlength="800">${esc(d?.motif || '')}</textarea>
      <button class="btn plein" type="submit" style="margin-top:12px">Envoyer ma demande</button>
    </form>`;
  if (zone) zone.innerHTML = html; else { ouvrirModale(html); }
  $('#form-rec').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter; b.disabled = true;
    const { error } = await sb.from('recruteurs').upsert({
      profil_id: etat.session.user.id, entreprise: $('#r-ent').value.trim(), secteur: $('#r-sect').value.trim() || null,
      ville: $('#r-ville').value.trim() || null, site_web: $('#r-site').value.trim() || null, motif: $('#r-motif').value.trim() || null
    }, { onConflict: 'profil_id' });
    b.disabled = false;
    if (error) return erreur(error);
    if (!zone) fermerModale();
    toast('Demande envoyée à l\'administrateur.'); vueRecruteur();
  };
}
async function rechercheCandidats(demande) {
  const { data, error } = await sb.from('profils_pro')
    .select('profil_id, titre, ville, disponibilite, types_poste, photo_path, mis_a_jour_le, profils(nom_complet), competences(nom, niveau), langues(langue)')
    .neq('profil_id', etat.session.user.id).order('mis_a_jour_le', { ascending: false }).limit(500);
  if (error) throw error;
  const tous = (data || []).filter((c) => c.titre || c.competences?.length);
  const villes = [...new Set(tous.map((c) => (c.ville || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const langues = [...new Set(tous.flatMap((c) => (c.langues || []).map((l) => l.langue)))].sort((a, b) => a.localeCompare(b, 'fr'));
  vue.innerHTML = `
    <h1>Rechercher des candidats</h1>
    <p class="doux">${estAdmin() && demande?.statut !== 'valide' ? 'Accès administrateur. ' : demande ? `Recruteur pour <b>${esc(demande.entreprise)}</b>. ` : ''}Seuls les profils que leurs auteurs ont rendus visibles aux recruteurs apparaissent ici.</p>
    <div class="filtres-cand carte">
      <input id="f-q" type="search" placeholder="Compétence, métier ou nom (ex. : comptable, Excel, piano)">
      <select id="f-ville"><option value="">Toutes les villes</option>${villes.map((v) => `<option>${esc(v)}</option>`).join('')}</select>
      <select id="f-langue"><option value="">Toutes les langues</option>${langues.map((v) => `<option>${esc(v)}</option>`).join('')}</select>
      <select id="f-dispo"><option value="">Toutes disponibilités</option>${Object.entries(DISPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    </div>
    <div id="nb-cand" class="doux petit" style="margin:4px 0 10px"></div>
    <div id="liste-cand" class="liste"></div>`;
  const photos = {};
  await Promise.all(tous.filter((c) => c.photo_path).map(async (c) => { photos[c.profil_id] = await urlFichierPro(c.photo_path); }));
  const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const afficher = () => {
    const q = sansAccent($('#f-q').value.trim()), v = $('#f-ville').value, l = $('#f-langue').value, d = $('#f-dispo').value;
    const res = tous.filter((c) => {
      if (v && (c.ville || '').trim() !== v) return false;
      if (l && !(c.langues || []).some((x) => x.langue === l)) return false;
      if (d && c.disponibilite !== d) return false;
      if (!q) return true;
      const texte = sansAccent([c.titre, c.profils?.nom_complet, c.ville, ...(c.competences || []).map((x) => x.nom)].join(' '));
      return q.split(/\s+/).every((mot) => texte.includes(mot));
    });
    $('#nb-cand').textContent = `${res.length} candidat${res.length > 1 ? 's' : ''}`;
    $('#liste-cand').innerHTML = res.map((c) => `
      <a class="ligne-titre carte-cand" href="#/cv/${c.profil_id}">
        <div class="avatar petit-avatar">${photos[c.profil_id] ? `<img src="${esc(photos[c.profil_id])}" alt="">` : esc((c.profils?.nom_complet || '?').charAt(0).toUpperCase())}</div>
        <div class="lt-infos">
          <div class="lt-titre">${esc(c.profils?.nom_complet || 'Membre')}</div>
          <div class="lt-artiste">${esc(c.titre || '')}${c.ville ? ' · ' + esc(c.ville) : ''}</div>
          <div class="puces mini">${(c.competences || []).slice(0, 4).map((x) => `<span class="puce">${esc(x.nom)}</span>`).join('')}</div>
        </div>
        <span class="dispo dispo-${c.disponibilite}" title="${DISPOS[c.disponibilite]}">${c.disponibilite === 'disponible' ? 'Disponible' : c.disponibilite === 'a_l_ecoute' ? 'À l\'écoute' : 'Indisponible'}</span>
      </a>`).join('') || '<div class="vide"><span class="grand">🔎</span>Aucun candidat ne correspond à cette recherche.</div>';
  };
  ['#f-q', '#f-ville', '#f-langue', '#f-dispo'].forEach((s) => $(s).addEventListener('input', afficher));
  afficher();
}

// =========================================================
// COMMENTAIRES : RÉPONSES ET MODIFICATION (10 MINUTES)
// =========================================================
const DELAI_MODIF = 10 * 60 * 1000;
const modifiable = (d) => Date.now() - new Date(d).getTime() < DELAI_MODIF;
const minutesRestantes = (d) => Math.max(1, Math.ceil((DELAI_MODIF - (Date.now() - new Date(d).getTime())) / 60000));

async function chargerCommentaires(p, zone) {
  zone.innerHTML = '<div class="doux petit">Chargement…</div>';
  const { data, error } = await sb.from('publication_commentaires').select('id, contenu, cree_le, modifie_le, profil_id, parent_id, profils!profil_id(nom_complet), commentaire_jaimes(profil_id)')
    .eq('publication_id', p.id).order('cree_le', { ascending: true }).limit(300);
  if (error) return erreur(error);
  const uid = etat.session.user.id;
  const tous = data || [];
  await lireReactions('commentaire', tous.map((c) => c.id));
  const parId = Object.fromEntries(tous.map((c) => [c.id, c]));
  const racine = (c) => { let x = c, n = 0; while (x.parent_id && parId[x.parent_id] && n++ < 50) x = parId[x.parent_id]; return x.id; };
  const racines = tous.filter((c) => !c.parent_id || !parId[c.parent_id]);
  const boutonJaimeCom = (c) => {
    const j = c.commentaire_jaimes || [], moi = j.some((x) => x.profil_id === uid);
    return `<button class="jaime-com ${moi ? 'aime' : ''}" data-jaime-com="${c.id}" aria-pressed="${moi}" title="${moi ? 'Je n\'aime plus' : 'J\'aime'}">${moi ? '♥' : '♡'}<span>${j.length || ''}</span></button>`;
  };
  const ligne = (c, estReponse) => {
    const visé = c.parent_id && parId[c.parent_id];
    const aMoi = c.profil_id === uid;
    return `<div class="commentaire ${estReponse ? 'reponse' : ''}" data-c="${c.id}">
      <div class="com-tete"><a class="auteur" href="#/membre/${c.profil_id}">${esc(c.profils?.nom_complet || 'Membre')}</a>
        <span class="date">${momentPrecis(c.cree_le)}${c.modifie_le ? ' · modifié' : ''}</span></div>
      ${estReponse && visé && visé.parent_id ? `<div class="doux petit">↪ en réponse à ${esc(visé.profils?.nom_complet || 'Membre')}</div>` : ''}
      <p class="com-texte">${texteRiche(c.contenu)}</p>
      ${zoneReac('commentaire', c.id)}
      <div class="com-actions">
        ${boutonJaimeCom(c)}
        <button class="lien-bouton petit" data-repondre="${c.id}">Répondre</button>
        ${aMoi && modifiable(c.cree_le) ? `<button class="lien-bouton petit" data-modif-com="${c.id}" title="Modifiable pendant 10 minutes">Modifier</button>` : ''}
        ${aMoi || estAdmin() ? `<button class="lien-bouton petit" style="color:var(--doux)" data-suppr-com="${c.id}">Supprimer</button>` : ''}
      </div>
    </div>`;
  };
  const html = racines.map((r) => ligne(r, false) + tous.filter((c) => c.id !== r.id && c.parent_id && racine(c) === r.id).map((c) => ligne(c, true)).join('')).join('');
  zone.innerHTML = `${html}
    <form class="form-commentaire" data-principal><textarea class="zone-ecrire" rows="1" maxlength="1000" placeholder="Écrire un commentaire…" required></textarea><button class="btn petit" type="submit">Envoyer</button></form>`;
  const compteur = () => { const b = zone.closest('[data-pub]')?.querySelector('[data-com]'); if (b) b.textContent = `💬 ${p.nb_commentaires}`; };
  const envoyer = async (contenu, parent) => {
    const { error: e2 } = await sb.from('publication_commentaires').insert({ publication_id: p.id, profil_id: uid, contenu, parent_id: parent || null });
    if (e2) return erreur(e2);
    p.nb_commentaires++; compteur();
    await chargerCommentaires(p, zone);
    if (parent) toast('Réponse envoyée. L\'auteur du commentaire est prévenu.');
  };
  $('form[data-principal]', zone).onsubmit = async (e) => {
    e.preventDefault();
    const inp = $('textarea', e.target), contenu = inp.value.trim();
    if (contenu) await envoyer(contenu, null);
  };
  activerAppuiLong(zone, '.commentaire[data-c]', (el) => {
    const c = parId[el.dataset.c]; if (!c) return;
    ouvrirBarreReac($('.com-texte', el) || el, 'commentaire', c.id, [
      { libelle: '↩ Répondre', faire: () => $(`[data-repondre="${c.id}"]`, el)?.click() }, actionCopier(c.contenu)]);
  });
  zone.onclick = async (e) => {
    const rep = e.target.closest('[data-repondre]'), mod = e.target.closest('[data-modif-com]'), sup = e.target.closest('[data-suppr-com]');
    const jc = e.target.closest('[data-jaime-com]');
    if (jc) {
      if (jc.disabled) return;
      const c = parId[jc.dataset.jaimeCom]; c.commentaire_jaimes = c.commentaire_jaimes || [];
      const moi = c.commentaire_jaimes.some((x) => x.profil_id === uid);
      jc.disabled = true;
      const { error: ej } = moi
        ? await sb.from('commentaire_jaimes').delete().eq('commentaire_id', c.id).eq('profil_id', uid)
        : await sb.from('commentaire_jaimes').insert({ commentaire_id: c.id, profil_id: uid });
      jc.disabled = false;
      if (ej) return erreur(ej);
      c.commentaire_jaimes = moi ? c.commentaire_jaimes.filter((x) => x.profil_id !== uid) : [...c.commentaire_jaimes, { profil_id: uid }];
      jc.outerHTML = boutonJaimeCom(c);
      return;
    }
    if (rep) {
      const c = parId[rep.dataset.repondre], bloc = rep.closest('.commentaire');
      $$('.form-reponse', zone).forEach((f) => f.remove());
      bloc.insertAdjacentHTML('beforeend', `<form class="form-commentaire form-reponse"><textarea class="zone-ecrire" rows="1" maxlength="1000" placeholder="Répondre à ${esc(c.profils?.nom_complet || 'ce membre')}…" required></textarea><button class="btn petit" type="submit">Répondre</button></form>`);
      const f = $('.form-reponse', bloc); $('textarea', f).focus();
      f.onsubmit = async (ev) => { ev.preventDefault(); const t = $('textarea', f).value.trim(); if (t) await envoyer(t, c.id); };
    }
    if (mod) {
      const c = parId[mod.dataset.modifCom], bloc = mod.closest('.commentaire'), texte = $('.com-texte', bloc);
      texte.outerHTML = `<form class="form-commentaire form-modif"><textarea class="zone-ecrire" rows="1" maxlength="1000" required>${esc(c.contenu)}</textarea><button class="btn petit" type="submit">Enregistrer</button><button class="btn secondaire petit" type="button" data-annuler>Annuler</button></form>`;
      const f = $('.form-modif', bloc); const i = $('textarea', f); ajusterZone(i); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
      $('[data-annuler]', f).onclick = () => chargerCommentaires(p, zone);
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const t = i.value.trim(); if (!t) return;
        const { error: e3 } = await sb.from('publication_commentaires').update({ contenu: t }).eq('id', c.id);
        if (e3) return erreur(e3);
        toast('Commentaire modifié.'); chargerCommentaires(p, zone);
      };
    }
    if (sup) {
      const { error: e3 } = await sb.from('publication_commentaires').delete().eq('id', sup.dataset.supprCom);
      if (e3) return erreur(e3);
      chargerCommentaires(p, zone);
    }
  };
}

// Modifier ma publication pendant 10 minutes
function modifierPublication(p, apres) {
  const evt = p.type === 'evenement';
  const local = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  ouvrirModale(`<h2 style="margin-top:0">Modifier ${evt ? 'l\'événement' : 'la publication'}</h2>
    <p class="doux petit">Encore ${minutesRestantes(p.cree_le)} min pour modifier.${!estAdmin() && !estModerateur() && p.statut === 'publie' ? ' Après modification, elle repassera en validation par l\'administrateur.' : ''}</p>
    <form id="f-modif-pub">
      ${evt ? `<label for="m-titre">Titre</label><input id="m-titre" required maxlength="120" value="${esc(p.evt_titre || '')}">
        <label for="m-date">Date et heure</label><input id="m-date" type="datetime-local" required value="${local(p.evt_date)}">
        <label for="m-lieu">Lieu</label><input id="m-lieu" maxlength="120" value="${esc(p.evt_lieu || '')}">
        ${champsBillet(p)}` : ''}
      <label for="m-texte">${evt ? 'Description' : 'Texte'}</label><textarea id="m-texte" rows="5" maxlength="3000">${esc(p.texte || '')}</textarea>
      <button class="btn plein" type="submit" style="margin-top:12px">Enregistrer</button>
    </form>`);
  brancherChampsBillet();
  $('#f-modif-pub').onsubmit = async (e) => {
    e.preventDefault();
    const d = { texte: $('#m-texte').value.trim() || null };
    if (evt) {
      const date = new Date($('#m-date').value);
      if (isNaN(date)) return toast('Choisissez la date et l\'heure.', true);
      try { Object.assign(d, { evt_titre: $('#m-titre').value.trim(), evt_date: date.toISOString(), evt_lieu: $('#m-lieu').value.trim() || null, ...lireChampsBillet() }); d.__cats = lireCategories(); }
      catch (err) { return toast(err.message, true); }
    } else if (!d.texte && !photosDe(p).length) return toast('Le texte ne peut pas être vide.', true);
    const cats = d.__cats; delete d.__cats;
    const { error } = await sb.from('publications').update(d).eq('id', p.id);
    if (error) return erreur(error);
    if (evt) { try { await enregistrerCategories(p.id, cats || []); } catch (err) { return erreur(err); } }
    fermerModale();
    toast(!estAdmin() && !estModerateur() && p.statut === 'publie' ? 'Modifiée. Elle sera de nouveau visible après validation.' : 'Publication modifiée.');
    apres?.();
  };
}

// =========================================================
// NOTIFICATIONS DES MEMBRES (cloche)
// =========================================================
async function majBadgeNotifs() {
  const pastille = $('#badge-notifs');
  if (!pastille) return;
  if (!etat.session) { pastille.classList.add('cache'); return; }
  const { data } = await sb.rpc('nb_notifications_non_lues');
  const n = Number(data || 0);
  pastille.textContent = n > 99 ? '99+' : String(n);
  pastille.classList.toggle('cache', !n);
}
setInterval(() => { if (document.visibilityState === 'visible') majBadgeNotifs(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') majBadgeNotifs(); });

async function vueNotifications() {
  chargement();
  const { data, error } = await sb.from('notifications').select('*, publications(type)').neq('genre', 'message').order('cree_le', { ascending: false }).limit(100);
  if (error) throw error;
  const liste = data || [];
  const icone = { reponse_commentaire: '↪', commentaire_publication: '💬', jaime_commentaire: '♥', direct: '📺', appel: '📞', abonnement: '✓', echeance: '⏳', annonce: '💼', candidature: '📨', priorite: '⭐', priorite_activite: '⭐', nouveaute: '✦', paiement: '💰', moderation: '🛡', plan_lecture: '📖', profil: '👤', playlist: '🎶', outils: '🖥', communion: '🏠' };
  vue.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
      <h1 style="margin:0">Notifications</h1>
      ${liste.length ? '<button class="btn secondaire petit" id="vider-notifs">Tout effacer</button>' : ''}
    </div>
    <p class="doux petit">Nouvelles publications, événements, annonces et musiques, réponses, commentaires, directs et appels.</p>
    <label class="reglage-nouveautes"><input type="checkbox" id="chk-nouveautes" checked> <span>M'avertir de chaque nouvelle publication, annonce ou musique</span></label>
    <div class="liste liste-simple" id="liste-notifs">${liste.map((n) => `
      <button class="ligne-titre notif ${n.lu_le ? '' : 'non-lu'}" data-notif="${n.id}">
        <span class="notif-ico">${icone[n.genre] || '🔔'}</span>
        <span class="lt-infos"><span class="lt-titre" style="white-space:normal">${esc(n.texte)}</span><span class="lt-artiste">${momentPrecis(n.cree_le)}</span></span>
      </button>`).join('') || '<div class="vide"><span class="grand">🔔</span>Aucune notification pour le moment.</div>'}</div>
    <div id="zone-notif-membre" style="margin-top:16px"></div>`;
  carteNotifications($('#zone-notif-membre'));
  $('#liste-notifs').onclick = (e) => {
    const b = e.target.closest('[data-notif]'); if (!b) return;
    const n = liste.find((x) => x.id === b.dataset.notif);
    if (n.genre === 'direct' && n.direct_id) { location.hash = `#/direct/${n.direct_id}`; return; }
    if (n.genre === 'appel' && n.acteur_id) { location.hash = `#/messages/${n.acteur_id}`; return; }
    if (n.genre === 'abonnement' || n.genre === 'echeance') { location.hash = '#/formules'; return; }
    if (n.genre === 'bible') { location.hash = '#/bible/jour'; return; }
    if (n.genre === 'inscription') { location.hash = '#/admin/membres'; return; }
    if (n.genre === 'moderation') { location.hash = '#/moderation'; return; }
    if (n.genre === 'profil') { location.hash = '#/profil'; return; }
    if (n.genre === 'playlist') { location.hash = '#/playlists'; return; }
    if (n.genre === 'communion') { location.hash = '#/communions/' + (n.communion_id || ''); return; }
    if (n.genre === 'communication') { location.hash = '#/communions/annonces/' + (n.communication_id || ''); return; }
    if (n.genre === 'cv') { location.hash = '#/cv/' + ((n.texte || '').startsWith('📥') ? etat.session.user.id : n.acteur_id); return; }
    if (n.genre === 'plan_lecture' && n.plan_lecture_id) { location.hash = '#/bible/plan/' + n.plan_lecture_id; return; }
    if (n.genre === 'priorite_activite' && n.enseignement_id) { location.hash = '#/enseignements/partage/' + n.enseignement_id; return; }
    if (n.genre === 'paiement') { location.hash = etat.profil?.role === 'admin' && /à encaisser/.test(n.texte) ? '#/admin/paiements' : n.publication_id ? '#/pub/' + n.publication_id : n.titre_id ? '#/titre/' + n.titre_id : '#/paiements'; return; }
    if (n.genre === 'annonce') { location.hash = '#/affaires/mes'; return; }
    if (n.genre === 'candidature') { location.hash = '#/candidatures'; return; }
    if (/^🎓/.test(n.texte || '')) { location.hash = /^🎓 Nouvel enseignement PDF/.test(n.texte) ? '#/enseignements/pdf' : '#/enseignements'; return; }
    if (n.genre === 'priorite' && n.acteur_id) { location.hash = '#/membre/' + n.acteur_id; return; }
    if (n.annonce_id) { location.hash = '#/annonce/' + n.annonce_id; return; }
    if (n.titre_id) { location.hash = '#/titre/' + n.titre_id; return; }
    if (n.publication_id) {
      try { sessionStorage.setItem('mw-cible', n.publication_id); if (n.commentaire_id) sessionStorage.setItem('mw-cible-com', n.commentaire_id); } catch (_) {}
      location.hash = n.publications?.type === 'evenement' ? '#/accueil/evenements' : '#/accueil/actualites';
    }
  };
  // Réglage : recevoir ou non les nouveautés
  sb.from('reglages_notifications').select('nouveautes').eq('profil_id', etat.session.user.id).maybeSingle()
    .then(({ data: r }) => { if (r && $('#chk-nouveautes')) $('#chk-nouveautes').checked = r.nouveautes; });
  $('#chk-nouveautes').onchange = async (e) => {
    const { error: e2 } = await sb.from('reglages_notifications').upsert({ profil_id: etat.session.user.id, nouveautes: e.target.checked, mis_a_jour_le: new Date().toISOString() });
    if (e2) { e.target.checked = !e.target.checked; return erreur(e2); }
    toast(e.target.checked ? 'Vous serez averti de chaque nouveauté.' : 'Vous ne recevrez plus les nouveautés (seulement ce qui vous concerne).');
  };
  $('#vider-notifs')?.addEventListener('click', async () => {
    const { error: e2 } = await sb.from('notifications').delete().eq('destinataire_id', etat.session.user.id);
    if (e2) return erreur(e2);
    vueNotifications();
  });
  if (liste.some((n) => !n.lu_le)) { await sb.rpc('marquer_notifications_lues'); majBadgeNotifs(); }
}

// Lien direct vers une publication : ouvre le bon onglet de l'Accueil et la met en évidence
async function vueLienPublication(id) {
  chargement();
  const { data: p } = await sb.from('publications').select('id, type').eq('id', id).maybeSingle();
  if (!p) { vue.innerHTML = '<div class="vide"><span class="grand">✦</span>Cette publication n\'est plus disponible.</div>'; return; }
  try { sessionStorage.setItem('mw-cible', p.id); } catch (_) {}
  location.replace(p.type === 'evenement' ? '#/accueil/evenements' : '#/accueil/actualites');
}
// Lien direct vers une annonce de l'espace Affaires
async function vueLienAnnonce(id) {
  chargement();
  const { data: a } = await sb.from('annonces').select('id, categorie, statut').eq('id', id).maybeSingle();
  if (!a || a.statut !== 'publie') { vue.innerHTML = '<div class="vide"><span class="grand">💼</span>Cette annonce n\'est plus disponible.</div>'; return; }
  try { sessionStorage.setItem('mw-annonce', a.id); } catch (_) {}
  location.replace('#/affaires/' + a.categorie);
}
// Ouvre la publication visée par une notification (défilement + commentaires ouverts)
// Place un élément au centre de l'écran, et l'y garde pendant que les images finissent de charger
function centrerEcran(el0, { surligner = true, selecteur = null } = {}) {
  // l'élément peut être redessiné entre-temps (commentaires rechargés) : on le retrouve par son sélecteur
  const trouver = () => (selecteur && $(selecteur)) || el0;
  let el = trouver();
  if (!el) return;
  let touche = false;
  const stop = () => { touche = true; };
  addEventListener('touchstart', stop, { once: true, passive: true }); addEventListener('wheel', stop, { once: true, passive: true });
  const ecart = () => {
    el = trouver();
    const r = el.getBoundingClientRect(), haut = ($('.entete')?.offsetHeight || 0), bas = ($('.nav')?.offsetHeight || 0) + ($('#lecteur:not(.cache)')?.offsetHeight || 0);
    const zone = innerHeight - haut - bas;
    // centré dans la partie visible (entre l'en-tête et la barre du bas) ; s'il est plus grand que l'écran, on montre son début
    return r.height < zone ? r.top - haut - (zone - r.height) / 2 : r.top - haut - 12;
  };
  scrollBy({ top: ecart(), behavior: 'smooth' });
  // Les photos qui se chargent décalent la page : on recorrige jusqu'à ce que tout soit stable
  let n = 0;
  const t = setInterval(() => {
    if (touche || ++n > 14) return clearInterval(t);
    if (!trouver()?.isConnected) return;
    const d = ecart();
    if (Math.abs(d) > 20) scrollBy({ top: d, behavior: 'auto' });
  }, 450);
  if (surligner) { el.classList.add('cible'); setTimeout(() => trouver()?.classList.remove('cible'), 2600); }
}
function ouvrirCibleFil() {
  let cible = null, cibleCom = null;
  try { cible = sessionStorage.getItem('mw-cible'); cibleCom = sessionStorage.getItem('mw-cible-com'); sessionStorage.removeItem('mw-cible'); sessionStorage.removeItem('mw-cible-com'); } catch (_) {}
  if (!cible) return;
  const carte = $(`[data-pub="${cible}"]`);
  if (!carte) return toast('Cette publication n\'est plus disponible.', true);
  const b = $('[data-com]', carte), zone = $('.zone-com', carte);
  if (b && zone?.classList.contains('cache')) b.click();
  if (!cibleCom) return centrerEcran(carte, { selecteur: `[data-pub="${cible}"]` });
  // Notification d'un commentaire : on attend que les commentaires soient chargés, puis on centre ce commentaire
  let essais = 0;
  const chercher = () => {
    const sel = `[data-pub="${cible}"] [data-c="${cibleCom}"]`, c = $(sel);
    if (c) return centrerEcran(c, { selecteur: sel });
    if (++essais < 40) setTimeout(chercher, 150); else centrerEcran(carte, { selecteur: `[data-pub="${cible}"]` });
  };
  chercher();
}

// =========================================================
// DIRECTS (vidéo YouTube, entourée par MongongoWay)
// =========================================================
function extraireYoutube(url) {
  const s = String(url || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
const miniatureYoutube = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

// Bandeau en haut de l'Accueil : direct en cours, prochain direct, bouton de l'administrateur
async function bandeauDirects(zone) {
  if (!zone) return;
  const { data } = await sb.from('directs').select('id, titre, statut, debut_prevu, demarre_le, youtube_id').in('statut', ['en_direct', 'programme'])
    .order('statut', { ascending: true }).limit(5);
  const enCours = (data || []).find((d) => d.statut === 'en_direct');
  const prochain = (data || []).filter((d) => d.statut === 'programme').sort((a, b) => new Date(a.debut_prevu || 0) - new Date(b.debut_prevu || 0))[0];
  zone.innerHTML = `
    ${enCours ? `<a class="bandeau-direct" href="#/direct/${enCours.id}">
        <span class="point-direct"></span><span style="flex:1;min-width:0"><b>EN DIRECT</b> · ${esc(enCours.titre)}</span><span class="btn petit">Regarder</span></a>` : ''}
    ${!enCours && prochain ? `<a class="carte prochain-direct" href="#/accueil/directs">📺 <span style="flex:1;min-width:0"><b>Prochain direct :</b> ${esc(prochain.titre)}${prochain.debut_prevu ? `<br><span class="doux petit">${dateEvenement(prochain.debut_prevu)}</span>` : ''}</span></a>` : ''}
`;
}

function formulaireDirect(d = null) {
  const local = (x) => { if (!x) return ''; const y = new Date(x); y.setMinutes(y.getMinutes() - y.getTimezoneOffset()); return y.toISOString().slice(0, 16); };
  ouvrirModale(`<h2 style="margin-top:0">${d ? 'Modifier le direct' : 'Lancer un direct'}</h2>
    <p class="doux petit">Démarrez le direct sur YouTube (téléphone ou ordinateur), puis collez ici son lien. Tous les membres seront prévenus au démarrage.</p>
    <form id="f-direct">
      <label for="d-titre">Titre</label><input id="d-titre" required maxlength="120" value="${esc(d?.titre || '')}" placeholder="Ex. : Culte du dimanche">
      <label for="d-lien">Lien YouTube du direct</label><input id="d-lien" required value="${d ? 'https://youtu.be/' + d.youtube_id : ''}" placeholder="https://youtube.com/live/…">
      <label for="d-desc">Description (facultatif)</label><textarea id="d-desc" rows="3" maxlength="1000">${esc(d?.description || '')}</textarea>
      <label for="d-prevu">Programmer pour plus tard (facultatif)</label><input id="d-prevu" type="datetime-local" value="${local(d?.debut_prevu)}">
      <div class="boutons" style="margin-top:14px">
        <button class="btn" type="submit" data-mode="maintenant">🔴 Démarrer maintenant</button>
        <button class="btn secondaire" type="submit" data-mode="programmer">Programmer</button>
      </div>
    </form>`);
  $('#f-direct').onsubmit = async (e) => {
    e.preventDefault();
    const yt = extraireYoutube($('#d-lien').value);
    if (!yt) return toast('Lien YouTube non reconnu. Copiez le lien du direct depuis YouTube (Partager).', true);
    const mode = e.submitter?.dataset.mode;
    const prevu = $('#d-prevu').value ? new Date($('#d-prevu').value) : null;
    if (mode === 'programmer' && !prevu) return toast('Indiquez la date et l\'heure du direct.', true);
    const donnees = { titre: $('#d-titre').value.trim(), youtube_id: yt, description: $('#d-desc').value.trim() || null,
      debut_prevu: prevu ? prevu.toISOString() : null, statut: mode === 'maintenant' ? 'en_direct' : (d?.statut === 'en_direct' ? 'en_direct' : 'programme') };
    const r = d ? await sb.from('directs').update(donnees).eq('id', d.id).select('id').single() : await sb.from('directs').insert(donnees).select('id').single();
    if (r.error) return erreur(r.error);
    fermerModale();
    toast(donnees.statut === 'en_direct' ? 'Direct lancé : les membres sont prévenus.' : 'Direct programmé.');
    location.hash = `#/direct/${r.data.id}`;
  };
}

let minuterieDirect = null;
async function vueDirect(id) {
  chargement();
  const uid = etat.session.user.id;
  const { data: d, error } = await sb.from('directs').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!d) { vue.innerHTML = '<div class="vide"><span class="grand">📺</span>Ce direct n\'existe plus.</div>'; return; }
  const enDirect = d.statut === 'en_direct';
  const etiquette = enDirect ? '<span class="etiquette-direct"><span class="point-direct"></span>EN DIRECT</span>'
    : d.statut === 'programme' ? `<span class="badge">Programmé${d.debut_prevu ? ' · ' + dateEvenement(d.debut_prevu) : ''}</span>` : '<span class="badge">Rediffusion</span>';
  vue.innerHTML = `
    <div class="direct-page">
      <div class="direct-video">
        <div class="cadre-video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(d.youtube_id)}?autoplay=${enDirect ? 1 : 0}&playsinline=1&rel=0&modestbranding=1"
          title="${esc(d.titre)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
        <div class="direct-infos">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${etiquette}<span class="doux petit" id="nb-spect">${enDirect ? '' : d.pic_spectateurs ? `👁 ${d.pic_spectateurs} spectateur${d.pic_spectateurs > 1 ? 's' : ''} au plus fort` : ''}</span></div>
          <h1 style="margin:8px 0 4px">${esc(d.titre)}</h1>
          ${d.description ? `<p class="doux" style="margin:0">${texteRiche(d.description)}</p>` : ''}
          <p class="doux petit">${d.demarre_le ? 'Commencé ' + momentPrecis(d.demarre_le) : ''}${d.termine_le ? ' · terminé ' + momentPrecis(d.termine_le) : ''}</p>
          <div class="boutons">
            <a class="btn secondaire petit" href="#/soutien">♥ Soutenir</a>
            <a class="btn secondaire petit" href="https://www.youtube.com/watch?v=${encodeURIComponent(d.youtube_id)}" target="_blank" rel="noopener noreferrer">Ouvrir dans YouTube ↗</a>
            ${estAdmin() ? `${d.statut === 'programme' ? '<button class="btn petit" id="d-demarrer">🔴 Démarrer</button>' : ''}
              ${enDirect ? '<button class="btn danger petit" id="d-terminer">Terminer le direct</button>' : ''}
              <button class="btn secondaire petit" id="d-modifier">Modifier</button>
              <button class="btn secondaire petit" id="d-supprimer" style="color:var(--rouge)">Supprimer</button>` : ''}
          </div>
        </div>
      </div>
      <div class="direct-chat carte">
        <h3 style="margin:0 0 8px">${enDirect ? 'Discussion en direct' : 'Discussion'}</h3>
        <div id="chat-direct" class="chat-direct"><div class="doux petit">Chargement…</div></div>
        ${enDirect ? `<form id="f-chat" class="form-commentaire"><textarea class="zone-ecrire" rows="1" maxlength="300" placeholder="Écrire un message…" required></textarea><button class="btn petit" type="submit">Envoyer</button></form>`
          : `<p class="doux petit" style="margin:8px 0 0">${d.statut === 'programme' ? 'La discussion s\'ouvrira au début du direct.' : 'La discussion est fermée : voici les messages échangés pendant le direct.'}</p>`}
      </div>
    </div>`;

  let dernier = 0;
  const chargerChat = async () => {
    const zone = $('#chat-direct'); if (!zone) return;
    const { data: msgs } = await sb.from('direct_messages').select('id, contenu, cree_le, profil_id, profils(nom_complet)').eq('direct_id', id).order('cree_le', { ascending: true }).limit(300);
    const liste = msgs || [];
    if (liste.length === dernier && zone.dataset.charge) return;
    const enBas = zone.scrollHeight - zone.scrollTop - zone.clientHeight < 60;
    zone.dataset.charge = '1'; dernier = liste.length;
    zone.innerHTML = liste.map((m) => `<div class="msg-direct"><b>${esc(m.profils?.nom_complet || 'Membre')}</b> ${texteRiche(m.contenu)}
      ${m.profil_id === uid || estAdmin() ? `<button class="lien-bouton" data-suppr-msg="${m.id}" title="Supprimer">×</button>` : ''}</div>`).join('')
      || `<div class="doux petit">${enDirect ? 'Soyez le premier à écrire !' : 'Aucun message.'}</div>`;
    if (enBas) zone.scrollTop = zone.scrollHeight;
  };
  await chargerChat();
  $('#chat-direct').scrollTop = 1e6;
  $('#chat-direct').onclick = async (e) => {
    const b = e.target.closest('[data-suppr-msg]'); if (!b) return;
    await sb.from('direct_messages').delete().eq('id', b.dataset.supprMsg); dernier = -1; chargerChat();
  };
  $('#f-chat')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('textarea', e.target), contenu = inp.value.trim(); if (!contenu) return;
    const { error: e2 } = await sb.from('direct_messages').insert({ direct_id: id, profil_id: uid, contenu });
    if (e2) return erreur(e2);
    inp.value = ''; await chargerChat(); $('#chat-direct').scrollTop = 1e6;
  });
  const signaler = async () => {
    if (!enDirect || !$('#nb-spect')) return;
    const { data: n } = await sb.rpc('signaler_spectateur', { p_direct: id });
    if ($('#nb-spect')) $('#nb-spect').textContent = `👁 ${n || 1} spectateur${n > 1 ? 's' : ''}`;
  };
  await signaler();
  clearInterval(minuterieDirect);
  minuterieDirect = setInterval(() => {
    if (!location.hash.startsWith('#/direct/')) { clearInterval(minuterieDirect); return; }
    if (document.visibilityState !== 'visible') return;
    if (enDirect) chargerChat();
    if (Date.now() % 30000 < 5000) signaler();
  }, 5000);

  const changerStatut = async (statut, msg) => {
    const { error: e2 } = await sb.from('directs').update({ statut }).eq('id', id);
    if (e2) return erreur(e2);
    toast(msg); vueDirect(id);
  };
  $('#d-demarrer')?.addEventListener('click', () => changerStatut('en_direct', 'Direct lancé : les membres sont prévenus.'));
  $('#d-terminer')?.addEventListener('click', () => changerStatut('termine', 'Direct terminé : il reste disponible en rediffusion.'));
  $('#d-modifier')?.addEventListener('click', () => formulaireDirect(d));
  $('#d-supprimer')?.addEventListener('click', () => {
    ouvrirModale(`<h2 style="margin-top:0">Supprimer ce direct ?</h2><p class="doux">La rediffusion et sa discussion disparaîtront de MongongoWay (la vidéo reste sur YouTube).</p>
      <button class="btn danger plein" id="ok-suppr-d">Supprimer</button><button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
    $('#ok-suppr-d').onclick = async () => {
      const { error: e3 } = await sb.from('directs').delete().eq('id', id);
      if (e3) return erreur(e3);
      fermerModale(); toast('Direct supprimé.'); location.hash = '#/accueil/directs';
    };
  });
}

async function vueDirects() {
  chargement();
  const [{ data, error }, { data: nouveautes }] = await Promise.all([
    sb.from('directs').select('*').order('cree_le', { ascending: false }).limit(100),
    sb.rpc('nouveautes_fil')
  ]);
  if (error) throw error;
  const nbFil = Number(nouveautes?.actualites || 0) + Number(nouveautes?.evenements || 0);
  const liste = data || [];
  const carte = (d) => `<a class="carte-direct" href="#/direct/${d.id}">
      <div class="miniature" style="background-image:url('${miniatureYoutube(d.youtube_id)}')">${d.statut === 'en_direct' ? '<span class="etiquette-direct"><span class="point-direct"></span>EN DIRECT</span>' : ''}</div>
      <div style="padding:10px 12px"><b>${esc(d.titre)}</b><div class="doux petit">${d.statut === 'programme' ? 'Programmé' + (d.debut_prevu ? ' · ' + dateEvenement(d.debut_prevu) : '') : d.statut === 'en_direct' ? 'En cours' : 'Rediffusion · ' + dateCourte(d.demarre_le || d.cree_le)}</div></div>
    </a>`;
  const groupes = [['En direct', liste.filter((d) => d.statut === 'en_direct')], ['À venir', liste.filter((d) => d.statut === 'programme')], ['Rediffusions', liste.filter((d) => d.statut === 'termine')]];
  vue.innerHTML = `
    ${ongletsFil('directs', nbFil, liste.some((d) => d.statut === 'en_direct'), nouveautes)}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:4px">
      <h2 style="margin:0">Directs et rediffusions</h2>${estAdmin() ? '<button class="btn petit" id="lancer-direct-2">🔴 Lancer un direct</button>' : ''}
    </div>
    ${groupes.filter(([, l]) => l.length).map(([t, l]) => `<h2>${t}</h2><div class="grille-directs">${l.map(carte).join('')}</div>`).join('')
      || '<div class="vide"><span class="grand">📺</span>Aucun direct pour le moment.</div>'}`;
  $('#lancer-direct-2')?.addEventListener('click', () => formulaireDirect());
  $$('[data-fil]').forEach((b) => b.onclick = () => { location.hash = `#/accueil/${b.dataset.fil}`; });
}

// Barre d'onglets de l'Accueil : Actualités · Événements · Directs
function ongletsFil(actif, nbAutre, enDirect, nouveautes = null) {
  const nb = (o) => {
    if (o === actif) return 0;
    if (nouveautes) return Number((o === 'actualites' ? nouveautes.actualites : nouveautes.evenements) || 0);
    return actif === 'directs' ? 0 : nbAutre;
  };
  const p = (o) => (nb(o) ? ` <span class="pastille">${nb(o)}</span>` : '');
  return `<div class="onglets onglets-fil" style="margin-top:0">
      <button data-fil="actualites" class="${actif === 'actualites' ? 'actif' : ''}">Actualités${p('actualites')}</button>
      <button data-fil="evenements" class="${actif === 'evenements' ? 'actif' : ''}">Événements${p('evenements')}</button>
      <button data-fil="directs" class="${actif === 'directs' ? 'actif' : ''}">${enDirect ? '<span class="point-direct"></span> ' : ''}Directs</button>
      ${boutonLectureFil()}
      <button class="loupe-fil" data-loupe title="Rechercher un membre" aria-label="Rechercher un membre"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></button>
    </div>`;
}

// Loupe de l'Accueil : rechercher un profil par son nom
function rechercheMembres() {
  ouvrirModale(`
    <h3 style="margin-top:0">🔎 Rechercher un membre</h3>
    <div class="recherche" style="margin:0 0 10px"><input id="cherche-profil" type="search" placeholder="Tapez un nom (2 lettres au moins)…" autocomplete="off"></div>
    <div id="resultats-profil" class="liste liste-simple resultats-profil"><div class="doux petit" style="padding:8px 2px">Tapez au moins 2 lettres du nom.</div></div>
    <div class="actions-modale"><button class="btn secondaire" data-fermer>Fermer</button></div>`);
  const champ = $('#cherche-profil'), zone = $('#resultats-profil');
  setTimeout(() => champ.focus(), 50);
  let t = null, n = 0;
  champ.oninput = () => {
    clearTimeout(t);
    const q = champ.value.trim();
    if (q.length < 2) { zone.innerHTML = '<div class="doux petit" style="padding:8px 2px">Tapez au moins 2 lettres du nom.</div>'; return; }
    const ici = ++n;
    t = setTimeout(async () => {
      zone.innerHTML = '<div class="doux petit" style="padding:8px 2px">Recherche…</div>';
      const motif = q.replace(/[%_,()\\]/g, ' ').trim().split(/\s+/).join('%');
      const { data, error } = await sb.from('profils').select('id, nom_complet, photo_path')
        .ilike('nom_complet', `%${motif}%`).order('nom_complet').limit(30);
      if (ici !== n) return;
      if (error) { zone.innerHTML = '<div class="doux petit" style="padding:8px 2px">La recherche n\'a pas abouti. Réessayez.</div>'; return; }
      zone.innerHTML = (data || []).map((m) => `
        <a class="ligne-titre" href="#/membre/${m.id}" data-fermer>${avatar(m.nom_complet, m.photo_path)}
          <div class="lt-infos"><div class="lt-titre">${esc(m.nom_complet || 'Membre')}${m.id === etat.session?.user.id ? ' <span class="doux petit">(vous)</span>' : ''}</div></div><span class="doux">›</span></a>`).join('')
        || `<div class="vide" style="padding:14px">Aucun membre ne s'appelle « ${esc(q)} ».</div>`;
    }, 300);
  };
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-loupe]')) { e.preventDefault(); rechercheMembres(); } });

// =========================================================
// SOUTIEN AUX ARTISTES
// =========================================================
const sansAccent = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function vueSoutien() {
  if (MODE_PLAY) { location.replace('#/musique'); return; }
  chargement();
  await chargerProfil();
  const { data, error } = await sb.from('artistes')
    .select('id, nom_scene, type, biographie, profil_id, titres(count)')
    .eq('statut', 'valide');
  if (error) throw error;
  const artistes = (data || []).sort((a, b) => a.nom_scene.localeCompare(b.nom_scene, 'fr', { sensitivity: 'base' }));
  const types = { solo: 'Artiste solo', groupe: 'Groupe', chorale: 'Chorale' };

  vue.innerHTML = `
    <div class="banniere">
      <h1>Soutenir un artiste</h1>
      <p>Encouragez les musiciens de Theway RDC par un don Mobile Money.</p>
    </div>
    <div class="recherche"><input id="cherche-artiste" type="search" placeholder="Rechercher un artiste, un groupe, une chorale…"></div>
    <div id="liste-artistes" class="liste"></div>`;

  const dessiner = (liste) => {
    let lettre = '';
    $('#liste-artistes').innerHTML = liste.length ? liste.map((a) => {
      const l = sansAccent(a.nom_scene).charAt(0).toUpperCase();
      const entete = l !== lettre ? `<div class="lettre">${esc(l)}</div>` : '';
      lettre = l;
      const nb = a.titres?.[0]?.count || 0;
      return `${entete}
        <div class="ligne-titre" data-artiste="${a.id}">
          <div class="avatar petit-avatar">${esc(a.nom_scene.charAt(0).toUpperCase())}</div>
          <div class="lt-infos">
            <div class="lt-titre">${esc(a.nom_scene)}</div>
            <div class="lt-artiste">${types[a.type] || ''} · ${nb} titre${nb > 1 ? 's' : ''}</div>
          </div>
          <button class="btn petit" data-soutenir="${a.id}">♥ Soutenir</button>
        </div>`;
    }).join('') : `<div class="vide"><span class="grand">♥</span>${artistes.length ? 'Aucun artiste ne correspond.' : 'Aucun artiste validé pour le moment.'}</div>`;
  };
  dessiner(artistes);
  $('#cherche-artiste').oninput = (e) => {
    const q = sansAccent(e.target.value.trim());
    dessiner(!q ? artistes : artistes.filter((a) => sansAccent(a.nom_scene).includes(q)));
  };
  $('#liste-artistes').onclick = (e) => {
    const l = e.target.closest('[data-artiste]');
    if (!l) return;
    const a = artistes.find((x) => x.id === l.dataset.artiste);
    if (a.profil_id === etat.session.user.id) return toast('Vous ne pouvez pas vous soutenir vous-même.', true);
    modaleSoutien(a);
  };
}

function modaleSoutien(a) {
  const part = Number(etat.tarifs.part_artiste_soutien_pourcent?.montant ?? 90);
  const mini = Number(etat.tarifs.soutien_minimum?.montant ?? 1);
  const choix = [1, 2, 5, 10].filter((v) => v >= mini);
  let valeur = choix[1] ?? choix[0] ?? mini;
  ouvrirModale(`
    <h2 style="margin-top:0">Soutenir ${esc(a.nom_scene)}</h2>
    ${a.biographie ? `<p class="doux petit">${esc(a.biographie).slice(0, 200)}</p>` : ''}
    <label>Montant (USD)</label>
    <div class="operateurs" style="grid-template-columns:repeat(4,1fr)">
      ${choix.map((v) => `<label><input type="radio" name="mt" value="${v}" ${v === valeur ? 'checked' : ''}><span>${v} $</span></label>`).join('')}
    </div>
    <input id="mt-libre" type="number" min="${mini}" step="0.5" placeholder="Autre montant (minimum ${montant(mini)})" style="margin-top:8px">
    <div class="carte" id="partage" style="margin:14px 0 0"></div>
    <label for="mot">Un mot pour l'artiste (facultatif)</label>
    <input id="mot" maxlength="300" placeholder="Ex. Que Dieu bénisse ton ministère !">
    <label>Payer avec</label>
    <div class="operateurs">
      <label><input type="radio" name="op" value="mpesa" checked><span>M-Pesa</span></label>
      <label><input type="radio" name="op" value="orange_money"><span>Orange Money</span></label>
      <label><input type="radio" name="op" value="airtel_money"><span>Airtel Money</span></label>
    </div>
    <label for="tel-don">Numéro Mobile Money</label>
    <input id="tel-don" type="tel" inputmode="tel" value="${esc((etat.profil?.telephone || '').replace('+243', '0'))}">
    ${NOTE_PAIEMENT}
    <button class="btn plein" id="envoyer-don">Envoyer</button>
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);

  const maj = () => {
    const libre = Number($('#mt-libre').value);
    valeur = libre > 0 ? libre : Number($('input[name=mt]:checked')?.value || 0);
    const pa = Math.round(valeur * part) / 100;
    $('#partage').innerHTML = `
      <div style="display:flex;justify-content:space-between"><span>${esc(a.nom_scene)} reçoit (${part} %)</span><b style="color:var(--or)">${montant(pa)}</b></div>
      <div style="display:flex;justify-content:space-between" class="doux petit"><span>Administration MongongoWay (${100 - part} %)</span><span>${montant(valeur - pa)}</span></div>`;
    $('#envoyer-don').textContent = `Demander à envoyer ${montant(valeur)}`;
  };
  $$('input[name=mt]').forEach((r) => r.onchange = () => { $('#mt-libre').value = ''; maj(); });
  $('#mt-libre').oninput = () => { if ($('#mt-libre').value) $$('input[name=mt]').forEach((r) => r.checked = false); maj(); };
  maj();

  $('#envoyer-don').onclick = () => {
    if (!(valeur >= mini)) return toast(`Le soutien minimum est de ${montant(mini)}.`, true);
    demanderPaiement({ p_type: 'soutien', p_artiste: a.id, p_montant: valeur, p_message: $('#mot').value.trim() || null }, $('#envoyer-don'), '#tel-don');
  };
}

// =========================================================
// DÉMARRAGE
// =========================================================
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installation = e; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---------- Mise à jour automatique ----------
// Version de l'app en cours (lue dans l'adresse de ce fichier : app.js?v=NN)
const VERSION_APP = Number(new URL(import.meta.url).searchParams.get('v')) || 0;
let majEnAttente = false;
async function verifierMiseAJour() {
  if (!VERSION_APP || document.visibilityState !== 'visible') return;
  try {
    const html = await (await fetch('index.html?verif=' + Date.now(), { cache: 'no-store' })).text();
    const enLigne = Number((html.match(/app\.js\?v=(\d+)/) || [])[1]) || 0;
    if (enLigne > VERSION_APP) { majEnAttente = true; appliquerMiseAJour(); }
  } catch (_) { /* pas de connexion : on réessaiera */ }
}
function occupe() {
  // On n'interrompt pas : musique ou clip en cours, formulaire en train d'être rempli, fenêtre ouverte, envoi en cours
  const clip = $$('video').some((v) => !v.paused);
  const saisie = $$('textarea, input:not([type=file]):not([type=search]):not([type=radio]):not([type=checkbox])').some((x) => x.value && x.offsetParent && !x.readOnly && x.id !== 'tel-paie' && x.id !== 'tel-don');
  const envoi = $$('button[disabled]').length > 0 || !!$('.progression:not(.cache)');
  const presentation = !!$('#pres');   // recueil de chants affiché en mode présentation
  return !audio.paused || etat.chargementAudio || clip || saisie || envoi || presentation || !$('#modale').classList.contains('cache');
}
function appliquerMiseAJour() {
  if (!majEnAttente) return;
  if (document.visibilityState !== 'visible') return;   // en arrière-plan : on n'interrompt jamais l'écoute
  if (!occupe()) { location.reload(); return; }
  // Occupé : on propose sans forcer
  if (!$('#bandeau-maj')) {
    document.body.insertAdjacentHTML('beforeend', `<div id="bandeau-maj" class="bandeau-maj">Nouvelle version disponible <button class="btn petit" id="btn-maj">Mettre à jour</button></div>`);
    $('#btn-maj').onclick = () => location.reload();
  }
}
// Vérification à chaque retour dans l'app et toutes les 10 minutes
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierMiseAJour(); });
setInterval(verifierMiseAJour, 10 * 60000);
setTimeout(verifierMiseAJour, 15000);
// Une mise à jour en attente s'applique dès que l'utilisateur n'est plus occupé (fin de chanson, changement de page)
audio.addEventListener('ended', () => setTimeout(appliquerMiseAJour, 500));
window.addEventListener('hashchange', () => setTimeout(appliquerMiseAJour, 300));

let premierChargement = true;
sb.auth.onAuthStateChange((evenement, session) => {
  const changement = !!etat.session !== !!session || etat.session?.user?.id !== session?.user?.id;
  etat.session = session;
  if (premierChargement || changement) {
    premierChargement = false;
    setTimeout(async () => {
      try { await chargerProfil(); } catch (e) { console.error(e); }
      demarrerPresence();
      if (!session) {
        audio.pause();
        document.body.classList.remove('avec-lecteur');
        $('#lecteur').classList.add('cache');
      }
      await router();
      if (session) { try { ecouterAppelsEntrants(); } catch (e) { console.warn(e); } }
      if (session && ouvertureFraiche) {
        ouvertureFraiche = false;
        let nouveauMembre = false; try { nouveauMembre = localStorage.getItem('mw-accueil-notif') === '1'; } catch (_) {}
        if (nouveauMembre && notifPossibles() && Notification.permission === 'default') {
          // Nouveau membre : l'invitation aux notifications passe en premier, le reste vient après
          setTimeout(() => accueilNotifications(), 700);
          setTimeout(() => verifierVersetDuJour(rappelEvenements), 9000); setTimeout(proposerDateNaissance, 14000); setTimeout(proposerLocalisation, 11000);
        } else {
          try { localStorage.removeItem('mw-accueil-notif'); } catch (_) {}
          setTimeout(() => verifierVersetDuJour(rappelEvenements), 1500); setTimeout(proposerDateNaissance, 6000); setTimeout(proposerLocalisation, 2500); setTimeout(verifierNotifications, 4000);
        }
      }
    }, 0);
  }
});

// =========================================================
// OUVERTURE ANIMÉE : le logo s'efface dès que l'app est prête
// =========================================================
(() => {
  const ouv = document.getElementById('ouverture');
  if (!ouv) return;
  const debut = performance.now();
  const dejaVu = ouv.classList.contains('deja');
  // 9 secondes en tout : devise entièrement visible à 2 s (≈ 7 s à l'écran), slogan à 6 s (≈ 3 s à l'écran)
  const duree = dejaVu ? 0 : 9000;
  let fini = false;
  const fermer = () => {
    if (fini) return; fini = true;
    try { sessionStorage.setItem('mw-ouvert', '1'); } catch (_) {}
    ouv.classList.add('sortie');
    setTimeout(() => ouv.remove(), 600);
  };
  const quandPret = () => setTimeout(fermer, Math.max(0, duree - (performance.now() - debut)));
  // Prête = la première page affichée (ou au plus tard 3 s après la durée prévue, même sans réseau)
  const obs = new MutationObserver(() => { if (vue.children.length && !vue.querySelector('.chargement')) { obs.disconnect(); quandPret(); } });
  obs.observe(vue, { childList: true, subtree: true });
  setTimeout(fermer, duree + 3000);
  ouv.addEventListener('click', () => { if (performance.now() - debut > duree) fermer(); });
})();

// ───────────── Musique de fond : webradios chrétiennes par style, sans lecteur visible ─────────────
// La personne choisit un style ; l'application cherche une radio chrétienne qui marche dans l'annuaire libre
// Radio Browser. La radio décide de l'ordre des chansons. Elle se coupe dès qu'un titre ou un clip de
// MongongoWay joue, puis reprend quand il s'arrête.
const STYLES_FOND = [
  { id: 'theway', nom: '🎶 Theway-musique', artiste: /theway/i },   // toutes les chansons de l'artiste, ordre aléatoire
  { id: 'gospel', nom: 'Gospel', q: [{ tagList: 'gospel' }, { tag: 'gospel' }] },
  { id: 'rnb', nom: 'R&B', q: [{ tagList: 'christian,r&b' }, { tagList: 'gospel,rnb' }, { tagList: 'christian,rnb' }, { tag: 'urban gospel' }, { tagList: 'gospel,soul' }] },
  { id: 'pop', nom: 'Pop', q: [{ tagList: 'christian,pop' }, { tag: 'christian pop' }, { tag: 'ccm' }, { tag: 'christian contemporary' }] },
  { id: 'slow', nom: 'Slow', q: [{ tagList: 'christian,soft' }, { tagList: 'christian,worship' }, { tag: 'worship' }, { tag: 'louange' }] },
  { id: 'reggae', nom: 'Reggae', q: [{ tagList: 'christian,reggae' }, { tagList: 'gospel,reggae' }, { tag: 'gospel reggae' }] },
  { id: 'jazz', nom: 'Jazz', q: [{ tagList: 'gospel,jazz' }, { tagList: 'christian,jazz' }] },
  { id: 'rock', nom: 'Rock', q: [{ tagList: 'christian,rock' }, { tag: 'christian rock' }] },
  { id: 'coupe-decale', nom: 'Coupé-décalé', q: [{ tagList: 'gospel,coupe decale' }, { tagList: 'gospel', countrycode: 'CI' }, { tagList: 'christian', countrycode: 'CI' }, { tagList: 'gospel,african' }] },
  { id: 'zouk', nom: 'Zouk', q: [{ tagList: 'gospel,zouk' }, { tagList: 'christian,zouk' }, { tagList: 'gospel', countrycode: 'HT' }, { tagList: 'gospel', countrycode: 'GP' }, { tagList: 'gospel', countrycode: 'MQ' }] },
  { id: 'instrumental', nom: 'Instrumental', q: [{ tagList: 'christian,instrumental' }, { tagList: 'gospel,instrumental' }, { tag: 'instrumental worship' }, { tag: 'christian instrumental' }, { tagList: 'worship,instrumental' }, { tagList: 'christian,piano' }] },
  { id: 'rumba', nom: 'Rumba', q: [{ tagList: 'gospel,rumba' }, { tagList: 'gospel', countrycode: 'CD' }, { tagList: 'christian', countrycode: 'CD' }, { tagList: 'gospel', countrycode: 'CG' }, { tagList: 'gospel,african' }] },
];
const SERVEURS_RADIO = ['https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info', 'https://all.api.radio-browser.info'];
const fond = { audio: null, style: null, actif: false, stations: [], i: 0, enPause: false, essai: null, genre: 0, radio: null };
try { const r = JSON.parse(localStorage.getItem('mw-fond') || '{}'); fond.actif = !!r.actif; fond.style = r.style || null; } catch (_) {}
const sauverFond = () => { try { localStorage.setItem('mw-fond', JSON.stringify({ actif: fond.actif, style: fond.style })); } catch (_) {} };

async function apiRadio(chemin) {
  for (const s of SERVEURS_RADIO) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(s + chemin, { signal: ctrl.signal }); clearTimeout(t);
      if (r.ok) return await r.json();
    } catch (_) { /* serveur suivant */ }
  }
  return null;
}
async function stationsDuStyle(st) {
  const vues = new Set(); const liste = [];
  for (const q of [...st.q, { tagList: 'gospel' }]) {
    const p = new URLSearchParams({ ...q, hidebroken: 'true', is_https: 'true', order: 'votes', reverse: 'true', limit: '25' });
    const r = await apiRadio('/json/stations/search?' + p);
    for (const s of r || []) {
      const url = s.url_resolved || s.url || '';
      if (!/^https:\/\//.test(url) || vues.has(url) || (s.lastcheckok === 0)) continue;
      if (s.codec && !/mp3|aac|ogg|opus/i.test(s.codec)) continue;
      vues.add(url); liste.push({ nom: s.name, url, uuid: s.stationuuid, general: !st.q.includes(q) });
    }
    if (liste.filter((x) => !x.general).length >= 6) break;
  }
  return liste;
}
function majBoutonFond() {
  const b = $('#btn-fond'); if (!b) return;
  b.classList.toggle('fond-actif', fond.actif);
  b.title = fond.actif ? `Musique de fond : ${STYLES_FOND.find((s) => s.id === fond.style)?.nom || ''}` : 'Musique de fond';
}
function arreterAudioFond() {
  clearTimeout(fond.essai);
  if (fond.audio) { fond.audio.onplaying = fond.audio.onerror = fond.audio.onended = fond.audio.onstalled = null; fond.audio.pause(); fond.audio.removeAttribute('src'); fond.audio.load(); }
  fond.audio = null;
}
function essayerStation(g) {
  if (g !== fond.genre || !fond.actif) return;
  arreterAudioFond();
  const s = fond.stations[fond.i];
  if (!s) { fond.radio = null; return toast('Aucune radio disponible pour ce style en ce moment. Réessayez plus tard.', true); }
  const a = new Audio(); a.preload = 'none'; a.volume = 0.6; a.dataset.fond = '1';
  fond.audio = a; fond.radio = s;
  let fini = false; // une seule bascule par radio (l'erreur et le refus de lecture arrivent parfois tous les deux)
  const suivante = () => { if (fini || g !== fond.genre || fond.audio !== a) return; fini = true; fond.i++; essayerStation(g); };
  a.onerror = suivante; a.onended = suivante;
  a.onplaying = () => { clearTimeout(fond.essai); apiRadio('/json/url/' + s.uuid); };
  fond.essai = setTimeout(() => { if (a.paused || a.readyState < 2) suivante(); }, 15000);
  a.src = s.url;
  if (!fond.enPause) a.play().catch((e) => { if (e?.name === 'NotAllowedError') { clearTimeout(fond.essai); attendreGeste(); } else suivante(); });
}
function attendreGeste() {
  const go = () => { document.removeEventListener('pointerdown', go, true); if (fond.actif && fond.audio && !fond.enPause) fond.audio.play().catch(() => {}); };
  document.addEventListener('pointerdown', go, true);
}
// Musique de fond tirée des chansons d'un artiste MongongoWay (Theway-musique), au hasard, sans lecteur visible
async function demarrerFondArtiste(st, g) {
  const { data: arts } = await sb.from('artistes').select('id, nom_scene');
  const ids = (arts || []).filter((a) => st.artiste.test(a.nom_scene || '')).map((a) => a.id);
  const { data } = ids.length ? await sb.from('titres').select('id, titre, album, audio_path, artiste_id')
    .eq('statut', 'publie').not('audio_path', 'is', null).in('artiste_id', ids).limit(1000) : { data: [] };
  if (g !== fond.genre) return;
  let liste = melanger((data || []).filter((t) => t.audio_path));
  if (!liste.length) return toast('Aucune chanson de Theway-musique disponible pour le moment.', true);
  fond.radio = null; let i = 0, erreurs = 0;
  const suivant = async () => {
    if (g !== fond.genre || !fond.actif) return;
    if (i >= liste.length) { liste = melanger(liste); i = 0; }   // tout joué : nouveau tirage au hasard
    const t = liste[i++];
    arreterAudioFond();
    const a = new Audio(); a.preload = 'auto'; a.volume = 0.6; a.dataset.fond = '1'; fond.audio = a;
    a.onended = () => { erreurs = 0; suivant(); };
    a.onerror = () => { if (++erreurs < 5) suivant(); };
    try { a.src = await urlAudio(t); } catch (_) { if (++erreurs < 5) suivant(); return; }
    if (g !== fond.genre || fond.audio !== a) return;
    if (!fond.enPause) a.play().catch((e) => { if (e?.name === 'NotAllowedError') attendreGeste(); });
  };
  fond.enPause = !!mediaMongongoEnCours() || lectureVocale.active;
  suivant();
}
async function demarrerFond(styleId) {
  if (etat.profil && !fondToutesRadios() && styleId !== 'theway') styleId = 'theway';   // radios réservées aux administrateurs
  const st = STYLES_FOND.find((s) => s.id === styleId); if (!st) return;
  fond.genre++; const g = fond.genre;
  arreterAudioFond(); fond.style = st.id; fond.actif = true; sauverFond(); majBoutonFond();
  if (st.artiste) return demarrerFondArtiste(st, g);
  fond.stations = await stationsDuStyle(st); fond.i = 0;
  if (g !== fond.genre) return;
  if (!fond.stations.length) { toast('Impossible de joindre les radios. Vérifiez votre connexion Internet.', true); return; }
  if (fond.stations[0].general) toast(`Pas encore de radio chrétienne « ${st.nom} » : une radio gospel joue à la place.`);
  fond.enPause = !!mediaMongongoEnCours();
  essayerStation(g);
}
function couperFond() { fond.genre++; fond.actif = false; sauverFond(); arreterAudioFond(); fond.radio = null; majBoutonFond(); }
// Un titre ou un clip de MongongoWay joue → la musique de fond s'arrête ; elle reprend quand il s'arrête.
const mediaMongongoEnCours = () => [...document.querySelectorAll('audio, video')].some((m) => !m.dataset.fond && !m.paused && !m.ended && !m.muted);
document.addEventListener('play', (e) => {
  if (e.target?.dataset?.fond) return;
  fond.enPause = true; fond.audio?.pause();
}, true);
const reprendreFond = (e) => {
  if (e.target?.dataset?.fond) return;
  setTimeout(() => {
    if (!fond.actif || mediaMongongoEnCours() || lectureVocale.active) return;   // pas pendant la lecture de la Bible
    fond.enPause = false;
    if (fond.audio) { if (fond.radio) fond.audio.src = fond.radio.url; fond.audio.play().catch(() => attendreGeste()); }
  }, 600);
};
// Coupe immédiatement tout ce qui joue : chanson, clip, vidéo, messages vocaux et musique de fond
function couperTousLesSons(sauf = null) {
  try { if (!audio.paused) audio.pause(); } catch (_) {}
  document.querySelectorAll('audio, video').forEach((m) => { if (m !== sauf && !m.dataset.fond && !m.paused && m.id !== 'audio-distant' && m.id !== 'video-distante' && m.id !== 'video-locale') m.pause(); });
  if (typeof fond !== 'undefined') { fond.enPause = true; fond.audio?.pause(); }
}
document.addEventListener('pause', reprendreFond, true);
document.addEventListener('ended', reprendreFond, true);

// Les radios ne sont proposées qu'aux administrateurs (A et B) ; les autres membres ont Theway-musique
const fondToutesRadios = () => estAdmin() || estModerateur();
const stylesFondPermis = () => (fondToutesRadios() ? STYLES_FOND : STYLES_FOND.filter((x) => x.id === 'theway'));
function modaleFond() {
  const actuel = fond.actif ? fond.style : null;
  const tout = fondToutesRadios();
  ouvrirModale(`<h3>🎵 Musique de fond</h3>
    <p class="doux petit">${tout ? 'Toutes les chansons de <b>Theway-musique</b> au hasard, ou de la musique chrétienne (français et anglais) diffusée par des radios Internet.' : 'Toutes les chansons de <b>Theway-musique</b>, dans un ordre aléatoire.'} Elle joue pendant que vous êtes dans l'application, sans lecteur à l'écran. Elle s'arrête quand vous écoutez une chanson, un clip, un message vocal ou la Bible audio, puis reprend ensuite.</p>
    <div class="styles-fond">${stylesFondPermis().map((s) => `<button class="puce-fond${s.id === actuel ? ' choisi' : ''}" data-style-fond="${s.id}">${s.nom}</button>`).join('')}</div>
    ${fond.actif && fond.radio ? `<p class="doux petit" style="margin-top:10px">En ce moment : ${esc(fond.radio.nom)}</p>` : ''}
    <div style="display:flex;gap:8px;margin-top:14px">
      ${fond.actif ? '<button class="btn secondaire" id="fond-couper">⏹ Couper la musique</button>' : ''}
      <button class="btn plein" data-fermer>Fermer</button></div>`);
  $('#modale-boite').querySelectorAll('[data-style-fond]').forEach((b) => b.onclick = () => {
    $('#modale-boite').querySelectorAll('.puce-fond').forEach((x) => x.classList.toggle('choisi', x === b));
    demarrerFond(b.dataset.styleFond);
    toast(`🎵 Musique de fond : ${b.textContent}`);
    setTimeout(fermerModale, 400);
  });
  $('#fond-couper')?.addEventListener('click', () => { couperFond(); fermerModale(); toast('Musique de fond coupée'); });
}
$('#btn-fond')?.addEventListener('click', modaleFond);
majBoutonFond();
// Au démarrage : on attend de savoir qui est connecté (administrateur ou non) avant de relancer la musique de fond
(function relancerFond(essai = 0) {
  if (!fond.actif || !fond.style) return;
  if (!etat.profil && essai < 30) return setTimeout(() => relancerFond(essai + 1), 300);
  if (!stylesFondPermis().some((x) => x.id === fond.style)) { fond.style = 'theway'; sauverFond(); }
  demarrerFond(fond.style);
})();

// ───────────── Bible : lecture du jour (Genèse → Apocalypse en 365 jours), verset du jour, méditation, audio, suivi ─────────────
// Textes du domaine public : Louis Segond 1910 (français) et King James (anglais), stockés dans Supabase.
const bible = { livres: null, trad: (() => { try { return localStorage.getItem('mw-bible-trad') === 'kjv' ? 'kjv' : 'ls1910'; } catch (_) { return 'ls1910'; } })() };
const VERSETS_DU_JOUR = [[43,3,16,16],[19,23,1,4],[50,4,13,13],[24,29,11,11],[45,8,28,28],[20,3,5,6],[23,41,10,10],[40,11,28,30],[6,1,9,9],[19,46,1,2],
  [45,12,2,2],[50,4,6,7],[19,121,1,2],[43,14,6,6],[48,5,22,23],[58,11,1,1],[19,27,1,1],[23,40,31,31],[40,6,33,33],[62,4,8,8],[46,13,4,7],[49,2,8,9],
  [19,37,4,5],[59,1,5,5],[60,5,7,7],[25,3,22,23],[43,16,33,33],[45,15,13,13],[19,118,24,24],[47,5,17,17],[5,31,6,6],[19,91,1,2],[40,5,14,16],[51,3,23,23],
  [58,12,1,2],[43,15,5,5],[45,10,9,9],[19,119,105,105],[20,16,3,3],[23,26,3,3],[44,1,8,8],[54,4,12,12],[55,1,7,7],[66,3,20,20],[33,6,8,8],[36,3,17,17],
  [40,28,19,20],[19,34,8,8],[45,5,8,8],[52,5,16,18],[2,14,14,14],[19,139,14,14],[43,8,32,32],[47,12,9,9],[62,1,9,9],[38,4,6,6],[19,100,4,5],[23,43,2,2],[42,1,37,37],[18,19,25,25]];
const dateKin = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kinshasa' }).format(d);
async function livresBible() {
  if (bible.livres) return bible.livres;
  const { data, error } = await sb.from('bible_livres').select('*').order('num');
  if (error) throw error;
  bible.livres = data; return data;
}
const nomLivre = (n, trad = bible.trad) => { const l = bible.livres?.find((x) => x.num === n); return l ? (trad === 'kjv' ? l.nom_en : l.nom_fr) : '?'; };
function refPassage(p, trad = bible.trad) {
  const a = `${nomLivre(p.debut_livre, trad)} ${p.debut_chap}:${p.debut_vers}`;
  if (p.debut_livre === p.fin_livre && p.debut_chap === p.fin_chap) return p.fin_vers > p.debut_vers ? `${a}-${p.fin_vers}` : a;
  return `${a} → ${p.debut_livre === p.fin_livre ? '' : nomLivre(p.fin_livre, trad) + ' '}${p.fin_chap}:${p.fin_vers}`;
}
// Versets d'un passage, même s'il couvre plusieurs chapitres ou livres
async function versetsPassage(p, trad = bible.trad) {
  const tous = [];
  for (let l = p.debut_livre; l <= p.fin_livre; l++) {
    let q = sb.from('bible_versets').select('livre, chapitre, verset, texte').eq('traduction', trad).eq('livre', l);
    if (l === p.debut_livre) q = q.gte('chapitre', p.debut_chap);
    if (l === p.fin_livre) q = q.lte('chapitre', p.fin_chap);
    const { data, error } = await q.order('chapitre').order('verset').limit(3000);
    if (error) throw error;
    tous.push(...data);
  }
  const cle = (l, c, v) => l * 1e6 + c * 1e3 + v;
  const deb = cle(p.debut_livre, p.debut_chap, p.debut_vers), fin = cle(p.fin_livre, p.fin_chap, p.fin_vers);
  return tous.filter((v) => { const k = cle(v.livre, v.chapitre, v.verset); return k >= deb && k <= fin; });
}
// « Jean 3:16-18 » → passage (noms français ou anglais)
function lireReference(txt) {
  const m = String(txt || '').trim().match(/^(.+?)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!m) return null;
  const sansAccent = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const l = bible.livres?.find((x) => [x.nom_fr, x.nom_en].some((n) => sansAccent(n) === sansAccent(m[1])))
    || bible.livres?.find((x) => [x.nom_fr, x.nom_en].some((n) => sansAccent(n).startsWith(sansAccent(m[1]))));
  if (!l) return null;
  const c = +m[2], v1 = m[3] ? +m[3] : 1, v2 = m[4] ? +m[4] : (m[3] ? +m[3] : 200);
  return { debut_livre: l.num, debut_chap: c, debut_vers: v1, fin_livre: l.num, fin_chap: c, fin_vers: Math.max(v1, v2) };
}
const htmlVersets = (vs, avecChap = false) => {
  let chap = null;
  return vs.map((v) => {
    const t = (avecChap && (v.chapitre !== chap)) ? `<h3 class="bible-chap">${esc(nomLivre(v.livre))} ${v.chapitre}</h3>` : '';
    chap = v.chapitre;
    return `${t}<p class="verset" data-v="${v.livre}-${v.chapitre}-${v.verset}"><sup>${v.verset}</sup> ${esc(v.texte)}</p>`;
  }).join('');
};
const choixTraduction = () => `<div class="choix-trad">
  <button data-trad="ls1910" class="${bible.trad === 'ls1910' ? 'actif' : ''}">Français</button><button data-trad="kjv" class="${bible.trad === 'kjv' ? 'actif' : ''}">English</button></div>`;
function brancherTraduction(rafraichir) {
  vue.querySelectorAll('[data-trad]').forEach((b) => b.onclick = () => {
    bible.trad = b.dataset.trad; try { localStorage.setItem('mw-bible-trad', bible.trad); } catch (_) {}
    arreterLectureVocale(); rafraichir();
  });
}

// ---- Bible audio : la voix du téléphone lit le texte affiché, verset par verset ----
const lectureVocale = { active: false, i: 0, versets: [] };
// Musique douce sous la lecture, au choix : aucune, une radio chrétienne (style de la musique de fond) ou des titres MongongoWay
const accomp = { audio: null, jeton: 0 };
const choixAccomp = () => { try { return localStorage.getItem('mw-bible-musique2') || 'quietseas'; } catch (_) { return 'quietseas'; } };
const VOLUME_ACCOMP = 0.28;   // musique sous la voix (relevée : 0.15 était trop bas)
const ALBUMS_BIBLE = ['Quiet Seas'];   // musique sous la lecture vocale de la Bible : uniquement l'album Quiet Seas
// Écran allumé pendant la lecture vocale de la Bible
const veille = { verrou: null };
async function garderEcranAllume() {
  try { if ('wakeLock' in navigator && !veille.verrou) { veille.verrou = await navigator.wakeLock.request('screen'); veille.verrou.addEventListener('release', () => { veille.verrou = null; }); } } catch (_) {}
}
function libererEcran() { try { veille.verrou?.release(); } catch (_) {} veille.verrou = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && lectureVocale.active) garderEcranAllume(); });
// La musique suit la voix : si la voix est coupée (arrêt, écran verrouillé, appel, application quittée), la musique s'arrête aussi
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && lectureVocale.active) arreterLectureVocale(); });
setInterval(() => {
  if (!lectureVocale.active) { if (accomp.audio) arreterAccomp(); return; }
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending || lectureVocale.enchainement || lectureVocale.pause) { lectureVocale.silence = 0; return; }
    lectureVocale.silence = (lectureVocale.silence || 0) + 1;
    if (lectureVocale.silence >= 3) arreterLectureVocale();   // plus de voix depuis ~6 s : on coupe la musique
  } catch (_) {}
}, 2000);
function arreterAccomp() {
  accomp.jeton++;
  if (accomp.audio) { accomp.audio.onended = accomp.audio.onerror = null; accomp.audio.pause(); accomp.audio.removeAttribute('src'); accomp.audio.load(); }
  accomp.audio = null;
}
async function lancerAccomp() {
  arreterAccomp();
  const mode = choixAccomp(); if (mode === 'aucune') return;
  const j = accomp.jeton;
  const jouerUrl = (url, suivant) => {
    if (j !== accomp.jeton) return;
    const a = new Audio(); a.dataset.fond = '1'; a.volume = VOLUME_ACCOMP; a.src = url; accomp.audio = a;
    a.onended = suivant; a.onerror = suivant;
    a.play().catch(() => {});
  };
  try {
    if (mode === 'radio') {
      const st = STYLES_FOND.find((x) => x.id === (fond.style || 'instrumental') && x.q) || STYLES_FOND.find((x) => x.id === 'instrumental');
      const stations = await stationsDuStyle(st); let i = 0;
      const suivante = () => { const s = stations[i++]; if (s) jouerUrl(s.url, suivante); };
      suivante();
    } else {
      let liste;
      if (mode === 'quietseas') {
        // Par défaut : uniquement l'album « Quiet Seas », dans un ordre aléatoire
        const { data } = await sb.from('titres').select('id, titre, album, audio_path, artistes(nom_scene)')
          .eq('statut', 'publie').not('audio_path', 'is', null).in('album', ALBUMS_BIBLE).limit(500);
        liste = melanger((data || []).filter((t) => t.audio_path && ALBUMS_BIBLE.includes(t.album)));
      } else {
        const cat = (await chargerCatalogue()).filter((t) => t.audio_path);
        const instr = cat.filter((t) => /instrument|playback/i.test(`${t.genre} ${t.album || ''} ${t.titre}`));
        liste = melanger(instr.length >= 3 ? instr : cat);
      }
      if (!liste.length) return; let i = 0;
      const suivant = async () => { const t = liste[i++ % Math.max(liste.length, 1)]; if (!t || j !== accomp.jeton) return; try { jouerUrl(await urlAudio(t), suivant); } catch (_) { suivant(); } };
      suivant();
    }
  } catch (_) { /* musique facultative */ }
}
// 📖 Lecture du jour : bandeau qui suit la lecture (verset écouté, ou passage visible à l'écran)
const suiviLecture = { ecoute: null };
function majSuiviLecture() {
  const bar = document.querySelector('.lj-suivi'); if (!bar) return false;
  const carte = document.querySelector('.lj-audio');
  const haut = (document.querySelector('header.entete')?.getBoundingClientRect().bottom || 0);
  bar.style.top = Math.max(0, haut) + 'px';
  bar.classList.toggle('visible', !!carte && carte.getBoundingClientRect().bottom < haut + 4);
  const ecoute = lectureVocale.active ? suiviLecture.ecoute : null;
  let ref, info, pct;
  if (ecoute) {
    ref = '🔊 ' + ecoute.livreChap; info = `${ecoute.reste} / ${ecoute.total} restants`;
    pct = ecoute.total ? ((ecoute.total - ecoute.reste) / ecoute.total) * 100 : 0;
  } else {
    const vs = [...document.querySelectorAll('.lj-texte .verset')]; if (!vs.length) return true;
    const limite = haut + 70; let i = vs.findIndex((v) => v.getBoundingClientRect().bottom > limite); if (i < 0) i = vs.length - 1;
    const [l, c, v] = (vs[i].dataset.v || '').split('-');
    ref = `📖 ${nomLivre(+l)} ${c}:${v}`; pct = ((i + 1) / vs.length) * 100; info = `${Math.round(pct)} % du passage`;
  }
  bar.querySelector('.ljs-ref').textContent = ref;
  bar.querySelector('.ljs-info').textContent = info;
  bar.querySelector('.lj-jauge i').style.width = pct.toFixed(1) + '%';
  bar.querySelector('[data-ljs=ecouter]').classList.toggle('cache', lectureVocale.active);
  const pz = bar.querySelector('[data-ljs=pause]');
  pz.classList.toggle('cache', !lectureVocale.active); pz.textContent = lectureVocale.pause ? '▶' : '⏸';
  bar.querySelector('[data-ljs=stop]').classList.toggle('cache', !lectureVocale.active);
  return true;
}
function brancherSuiviLecture() {
  const bar = document.querySelector('.lj-suivi'); if (!bar) return;
  bar.onclick = (e) => {
    const b = e.target.closest('[data-ljs]'); if (!b) return;
    if (b.dataset.ljs === 'pause') $('#btn-pause-bible')?.click(); else $('#btn-ecouter-bible')?.click();
    setTimeout(majSuiviLecture, 50);
  };
  let attente = false;
  const surDefilement = () => {
    if (attente) return; attente = true;
    requestAnimationFrame(() => { attente = false; if (!majSuiviLecture()) { window.removeEventListener('scroll', surDefilement); window.removeEventListener('resize', surDefilement); } });
  };
  window.addEventListener('scroll', surDefilement, { passive: true });
  window.addEventListener('resize', surDefilement, { passive: true });
  majSuiviLecture();
}
// Pendant l'écoute : versets qui restent à lire sur cette page (ex. « 71 / 82 versets restants »)
function majCompteVersets(reste = null, total = null, livreChap = '', cle = '') {
  document.querySelectorAll('.nb-versets').forEach((s) => {
    if (s.dataset.texte == null) s.dataset.texte = s.textContent;
    const j = s.closest('.lj-audio')?.querySelector('.lj-jauge i');
    if (j) j.style.width = reste == null || !total ? '0' : (((total - reste) / total) * 100).toFixed(1) + '%';
    suiviLecture.ecoute = reste == null ? null : { reste, total, livreChap };
    if (reste == null) { s.textContent = s.dataset.texte; s.classList.remove('en-cours'); return; }
    // livre et chapitre en cours, puis versets restants
    s.innerHTML = `${livreChap ? `<span class="nb-livre">📖 ${esc(livreChap)}${cle ? ` <button type="button" class="marquer-lecture ${versetsMarques.ids.has(cle) ? 'actif' : ''}" data-marquer="${cle}" title="Marquer ce verset">🔖</button>` : ''}</span>` : ''}<span><b>${reste}</b> / ${total} versets restants</span>`; s.classList.add('en-cours');
  });
}
function arreterLectureVocale() {
  lectureVocale.active = false; lectureVocale.pause = false;
  majCompteVersets();
  arreterAccomp(); libererEcran();
  try { speechSynthesis.cancel(); } catch (_) {}
  document.querySelectorAll('.verset.lu-voix').forEach((x) => x.classList.remove('lu-voix'));
  try { majBoutonsEcoute(); } catch (_) {}
  if (typeof fond !== 'undefined' && fond.actif && fond.enPause && !mediaMongongoEnCours()) { fond.enPause = false; fond.audio?.play().catch(() => {}); }
}
function voixPour(trad) {
  const voix = speechSynthesis.getVoices(); const langue = trad === 'kjv' ? 'en' : 'fr';
  return voix.find((v) => v.lang?.toLowerCase().startsWith(langue) && /google|natural|premium|enhanced/i.test(v.name)) || voix.find((v) => v.lang?.toLowerCase().startsWith(langue)) || null;
}
// ---- Voix de femme / voix d'homme (au choix, on peut alterner même pendant la lecture) ----
const VOIX_HOMME = /\b(paul|henri|claude|thomas|daniel|nicolas|jean|antoine|g[ée]rard|mathieu|r[ée]my|yves|alain|guillaume|fabrice|j[ée]r[ôo]me|david|mark|guy|james|george|alex|fred|ryan|male|homme|man)\b|x-fr[bd]|x-ca[bd]/i;
const VOIX_FEMME = /\b(am[ée]lie|audrey|denise|julie|hortense|marie|virginie|aur[ée]lie|sylvie|c[ée]line|chantal|[ée]lo[iï]se|zira|samantha|aria|jenny|susan|hazel|female|femme|woman)\b|x-fr[ac]|x-ca[ac]/i;
function genreVoix() { try { return localStorage.getItem('mw-bible-voix') === 'homme' ? 'homme' : 'femme'; } catch (_) { return 'femme'; } }
function choisirVoix(trad) {
  const genre = genreVoix();
  const langue = trad === 'kjv' ? 'en' : 'fr';
  const toutes = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith(langue));
  const motif = genre === 'homme' ? VOIX_HOMME : VOIX_FEMME;
  const bonnes = toutes.filter((v) => motif.test(v.name) || motif.test(v.voiceURI || ''));
  const trouvee = bonnes.find((v) => /google|natural|premium|enhanced|neural/i.test(v.name)) || bonnes[0];
  if (trouvee) return { voix: trouvee, pitch: 1 };
  // Pas de voix d'homme installée dans ce téléphone : la voix disponible est rendue plus grave
  return { voix: voixPour(trad), pitch: genre === 'homme' ? 0.62 : 1, grave: genre === 'homme' };
}
let avertiVoixGrave = false;
function changerVoix() {
  const g = genreVoix() === 'homme' ? 'femme' : 'homme';
  try { localStorage.setItem('mw-bible-voix', g); } catch (_) {}
  majBoutonsEcoute();
  toast(g === 'homme' ? '👨 Voix d\'homme' : '👩 Voix de femme');
  // Pendant la lecture : on relit le verset en cours avec la nouvelle voix
  if (lectureVocale.active && !lectureVocale.pause && lectureVocale.lire) {
    lectureVocale.jeton = (lectureVocale.jeton || 0) + 1;   // l'ancienne voix est ignorée, même si son arrêt arrive en retard
    try { speechSynthesis.cancel(); } catch (_) {}
    setTimeout(() => lectureVocale.lire?.(), 150);
  }
}
// ---- Marque-page de l'écoute : pause, et reprise plus tard là où on s'était arrêté ----
const MARQUE_BIBLE = 'mw-bible-marque';
function lireMarque() { try { return JSON.parse(localStorage.getItem(MARQUE_BIBLE) || 'null'); } catch (_) { return null; } }
function sauverMarque() {
  const el = lectureVocale.versets?.[lectureVocale.i]; if (!el?.dataset.v) return;
  const [livre, chap, verset] = el.dataset.v.split('-').map(Number);
  try { localStorage.setItem(MARQUE_BIBLE, JSON.stringify({ hash: location.hash, i: lectureVocale.i, livre, chap, verset, trad: bible.trad, le: Date.now() })); } catch (_) {}
}
function effacerMarque() { try { localStorage.removeItem(MARQUE_BIBLE); } catch (_) {} }
const texteMarque = (m) => `${nomLivre(m.livre)} ${m.chap}, verset ${m.verset}`;
const marqueIci = () => { const m = lireMarque(); return m && m.hash === location.hash && m.trad === bible.trad ? m : null; };
// Bandeau « Reprendre l'écoute » (Bible et chapitres) quand on s'est arrêté ailleurs
function bandeauMarque() {
  const m = lireMarque(); if (!m || m.hash === location.hash) return '';
  return `<button class="carte marque-bible" id="reprendre-marque">🔖 <span><b>Reprendre l'écoute</b><br><span class="doux petit">${esc(texteMarque(m))}</span></span><span class="btn petit">▶</span></button>`;
}
function brancherMarque() {
  $('#reprendre-marque')?.addEventListener('click', () => {
    const m = lireMarque(); if (!m) return;
    if (m.trad && m.trad !== bible.trad) { bible.trad = m.trad; try { localStorage.setItem('mw-bible-trad', m.trad); } catch (_) {} }
    try { sessionStorage.setItem('mw-reprendre-ecoute', '1'); } catch (_) {}
    if (location.hash === m.hash) demarrerEcoutePage(); else location.hash = m.hash;
  });
}
// À l'affichage d'un chapitre ou de la lecture du jour : branche les boutons et reprend si demandé
function demarrerEcoutePage() {
  if ($('#btn-voix-bible')) $('#btn-voix-bible').onclick = changerVoix;
  $('#btn-ecouter-bible').onclick = () => { if (lectureVocale.active) return arreterLectureVocale(); const m = marqueIci(); ecouterVersets(false, m ? m.i : 0); };
  $('#btn-pause-bible').onclick = () => (lectureVocale.pause ? reprendreLecture() : pauseLecture());
  $('#btn-debut-bible')?.addEventListener('click', () => { effacerMarque(); ecouterVersets(false, 0); });
  majBoutonsEcoute();
  let reprendre = false; try { reprendre = sessionStorage.getItem('mw-reprendre-ecoute') === '1'; sessionStorage.removeItem('mw-reprendre-ecoute'); } catch (_) {}
  const m = marqueIci();
  if (reprendre && m && !lectureVocale.active) ecouterVersets(false, m.i);
}
function majBoutonsEcoute() {
  const b = $('#btn-ecouter-bible'), p = $('#btn-pause-bible'), d = $('#btn-debut-bible'); if (!b) return;
  const m = marqueIci();
  b.textContent = lectureVocale.active ? '⏹ Arrêter' : m ? `▶ Reprendre (v. ${m.verset})` : '🔊 Écouter';
  if (p) { p.classList.toggle('cache', !lectureVocale.active); p.textContent = lectureVocale.pause ? '▶ Continuer' : '⏸ Pause'; }
  if (d) d.classList.toggle('cache', lectureVocale.active || !m);
  const vx = $('#btn-voix-bible');
  if (vx) { const h = genreVoix() === 'homme'; vx.textContent = h ? '👨 Voix d\'homme' : '👩 Voix de femme'; vx.title = 'Toucher pour passer à la voix ' + (h ? 'de femme' : 'd\'homme'); }
  majSuiviLecture();
}
function pauseLecture() {
  if (!lectureVocale.active || lectureVocale.pause) return;
  lectureVocale.pause = true; sauverMarque();
  try { speechSynthesis.cancel(); } catch (_) {}
  accomp.audio?.pause();
  majBoutonsEcoute();
  toast('⏸ Lecture en pause. Vous pourrez reprendre ici, même plus tard.');
}
function reprendreLecture() {
  if (!lectureVocale.pause) return;
  lectureVocale.pause = false; lectureVocale.silence = 0;
  if (accomp.audio) accomp.audio.play().catch(() => {}); else lancerAccomp();
  garderEcranAllume(); majBoutonsEcoute();
  lectureVocale.lire?.();
}
function ecouterVersets(enchaine = false, debut = 0) {
  if (!('speechSynthesis' in window)) return toast('La lecture à voix haute n\'est pas disponible sur ce téléphone.', true);
  if (lectureVocale.active && !enchaine) return arreterLectureVocale();
  const els = [...vue.querySelectorAll('.verset')];
  if (!els.length) return arreterLectureVocale();
  if (debut >= els.length) debut = 0;
  if (debut > 0 && !enchaine) toast(`▶ Reprise au verset ${els[debut].dataset.v?.split('-')[2] || debut + 1}`);
  lectureVocale.active = true; lectureVocale.pause = false; lectureVocale.i = debut; lectureVocale.versets = els; lectureVocale.silence = 0;
  // Chapitre suivant à enchaîner (seulement dans la lecture libre de la Bible)
  lectureVocale.suivant = vue.querySelector('.texte-bible[data-suivant]')?.dataset.suivant || null;
  majBoutonsEcoute();
  if (!enchaine) {
    couperTousLesSons();   // chanson, clip et musique de fond s'arrêtent tout de suite
    lancerAccomp();         // au chapitre suivant, la musique continue sans couper
  }
  garderEcranAllume();
  const v = voixPour(bible.trad);
  if (!v && !enchaine) toast(bible.trad === 'kjv' ? 'Aucune voix anglaise installée : la voix par défaut lira le texte.' : 'Aucune voix française installée : la voix par défaut lira le texte.');
  const lireSuivant = () => {
    if (!lectureVocale.active || lectureVocale.pause) return;
    const el = lectureVocale.versets[lectureVocale.i];
    els.forEach((x) => x.classList.remove('lu-voix'));
    if (!el && lectureVocale.suivant) {      // fin du chapitre : on passe au suivant et on continue
      lectureVocale.enchainement = true; lectureVocale.silence = 0;
      lectureVocale.cibleHash = lectureVocale.suivant;   // ce changement de page-là ne doit pas couper la lecture
      location.hash = lectureVocale.suivant;
      return;
    }
    if (!el) { effacerMarque(); return arreterLectureVocale(); }   // tout est lu : plus rien à reprendre
    if (!el.isConnected) return arreterLectureVocale();
    sauverMarque();
    { const [l, c, vv] = (el.dataset.v || '').split('-').map(Number); majCompteVersets(els.length - lectureVocale.i, els.length, l ? `${nomLivre(l)} ${c}:${vv}` : '', el.dataset.v); }
    el.classList.add('lu-voix'); el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const u = new SpeechSynthesisUtterance(el.textContent.replace(/^\s*\d+\s*/, ''));
    const cv = choisirVoix(bible.trad);   // relu à chaque verset : le changement de voix s'applique tout de suite
    if (cv.grave && !avertiVoixGrave) { avertiVoixGrave = true; toast('👨 Ce téléphone n\'a pas de voix d\'homme installée : la voix est rendue plus grave.'); }
    u.lang = bible.trad === 'kjv' ? 'en-US' : 'fr-FR'; if (cv.voix) u.voice = cv.voix; else if (v) u.voice = v; u.rate = 0.95; u.pitch = cv.pitch;
    const jeton = lectureVocale.jeton || 0;
    u.onend = () => { if (lectureVocale.pause || jeton !== (lectureVocale.jeton || 0)) return; lectureVocale.i++; lireSuivant(); };
    u.onerror = (e) => { if (lectureVocale.pause || jeton !== (lectureVocale.jeton || 0)) return; if (e.error === 'interrupted' || e.error === 'canceled') { if (lectureVocale.active) arreterLectureVocale(); } else { lectureVocale.i++; lireSuivant(); } };
    speechSynthesis.speak(u);
  };
  lectureVocale.lire = lireSuivant;
  lireSuivant();
}
window.addEventListener('hashchange', () => {
  if (lectureVocale.active && !lectureVocale.enchainement && location.hash !== lectureVocale.cibleHash) arreterLectureVocale();
});
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (_) {}

function brancherChoixMusique() {
  const sel = $('#bible-musique'); if (!sel) return;
  sel.value = choixAccomp();
  sel.onchange = () => { try { localStorage.setItem('mw-bible-musique2', sel.value); } catch (_) {} if (lectureVocale.active) lancerAccomp(); };
}
async function programmeDuJour(date) {
  const { data: reg } = await sb.from('bible_reglages').select('date_debut').eq('id', 1).maybeSingle();
  if (!reg) return null;
  const jours = Math.round((new Date(date + 'T12:00:00Z') - new Date(reg.date_debut + 'T12:00:00Z')) / 864e5);
  if (jours < 0) return { avant: true, date_debut: reg.date_debut };
  const jour = (jours % 365) + 1;
  const { data: p } = await sb.from('bible_programme').select('*').eq('jour', jour).maybeSingle();
  return p ? { ...p, date, date_debut: reg.date_debut } : null;
}
async function mesLecturesBible() {
  if (!etat.session) return [];
  const { data } = await sb.from('bible_lectures').select('date_prevue, jour, lu_le, a_temps').eq('profil_id', etat.session.user.id).order('date_prevue', { ascending: false }).limit(400);
  return data || [];
}
function serieBible(lectures, auj) {
  const lus = new Set(lectures.map((l) => l.date_prevue));
  let d = new Date(auj + 'T12:00:00Z'); if (!lus.has(auj)) d = new Date(d - 864e5);
  let n = 0; while (lus.has(d.toISOString().slice(0, 10))) { n++; d = new Date(d - 864e5); }
  return n;
}

async function vueBible(sous) {
  await livresBible();
  const reste = location.hash.replace(/^#\/bible\/?/, '').split('/');
  if (sous === 'lire') return vueBibleChapitre(+reste[1] || 0, +reste[2] || 1);
  if (sous === 'jour') return vueBibleJour(reste[1] || dateKin());
  if (sous === 'programme') return vueBibleProgramme();
  if (sous === 'suivi') return vueBibleSuivi(reste[1]);
  if (sous === 'marques') return vueVersetsMarques();
  if (sous === 'plan') return reste[1] ? (reste[2] ? vueBiblePlanJour(reste[1], +reste[2]) : vueBiblePlan(reste[1])) : vueBible();
  const auj = dateKin();
  const [p, lectures, medRes] = await Promise.all([programmeDuJour(auj), mesLecturesBible(), sb.from('bible_meditations').select('*').eq('date_jour', auj).maybeSingle()]);
  const med = medRes.data;
  const { refVj, vj } = await versetDuJourDonnees(auj, med);
  const luAuj = lectures.find((l) => l.date_prevue === auj);
  const serie = serieBible(lectures, auj);
  vue.innerHTML = `
    <div class="tete-bible"><h1>📖 Bible</h1>${choixTraduction()}</div>
    ${bandeauMarque()}
    <a class="carte lire-bible-haut vm-lien" href="#/bible/marques"><span class="lbh-ico">🔖</span><span><b>Versets marqués</b><br><span class="doux petit">Les versets que vous avez gardés</span></span></a>
    <a class="carte lire-bible-haut" href="#/bible/lire"><span class="lbh-ico">📚</span><span><b>Lire la Bible</b><br><span class="doux petit">Genèse → Apocalypse, chapitre par chapitre</span></span><span class="lbh-fleche">›</span></a>
    <section class="carte verset-jour">
      <div class="doux petit">VERSET DU JOUR · ${esc(dateLongue(auj))}</div>
      <blockquote>${vj.map((v) => esc(v.texte)).join(' ')}</blockquote>
      <div class="vj-ref">${esc(refPassage({ ...refVj, fin_vers: Math.min(refVj.fin_vers, vj.at(-1)?.verset || refVj.fin_vers) }))}</div>
      ${med?.meditation ? `<div class="meditation"><b>Méditation</b><p>${esc(med.meditation).replace(/\n/g, '<br>')}</p></div>` : ''}
      <button class="vj-barre" id="vj-ouvrir" type="button"><span id="vj-stats-bible" class="doux petit">…</span><span class="vj-barre-action">♡ J'aime · 💬 Commenter</span></button>
      <button class="btn secondaire petit vj-partager-bible" id="vj-partager-bible" type="button">📤 Partager le verset du jour</button>
      ${estAdmin() ? `<button class="lien-bouton petit" id="ecrire-meditation">✏️ ${med ? 'Modifier' : 'Écrire'} la méditation du jour</button>` : ''}
    </section>
    <section class="carte programme-jour ${luAuj ? 'fait' : ''}">
      ${p?.avant ? `<div class="doux">Le programme de lecture commence le ${esc(dateLongue(p.date_debut))}.</div>` : p ? `
      <div class="doux petit">PROGRAMME DE LECTURE D'AUJOURD'HUI · JOUR ${p.jour}/365</div>
      <div class="pj-ref">${esc(refPassage(p))}</div>
      <div class="doux petit">${p.nb_versets} versets · environ ${Math.max(5, Math.round(p.nb_versets / 7))} min</div>
      <div class="pj-actions">
        <a class="btn plein" href="#/bible/jour/${auj}">${luAuj ? '✓ Lu — relire' : '📖 Lire maintenant'}</a>
      </div>` : '<div class="doux">Programme indisponible.</div>'}
    </section>
    <section class="carte">
      <div class="progression-bible">
        <div><b>${lectures.length}</b><span class="doux petit">jour${lectures.length > 1 ? 's' : ''} lu${lectures.length > 1 ? 's' : ''}</span></div>
        <div><b>${serie}</b><span class="doux petit">jour${serie > 1 ? 's' : ''} d'affilée</span></div>
        <div><b>${p && !p.avant ? Math.round((lectures.filter((l) => l.date_prevue >= p.date_debut).length / 365) * 100) : 0} %</b><span class="doux petit">de la Bible</span></div>
      </div>
      <div class="sept-jours">${[6, 5, 4, 3, 2, 1, 0].map((k) => { const d = dateKin(new Date(Date.now() - k * 864e5)); const l = lectures.find((x) => x.date_prevue === d); return `<a href="#/bible/jour/${d}" class="${l ? 'lu' : ''}" title="${esc(dateLongue(d))}">${new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'narrow' })}</a>`; }).join('')}</div>
    </section>
    <section class="mes-plans" id="mes-plans"></section>
    <div class="carte rappel-bible"><label>🔔 Rappel quotidien si je n'ai pas encore lu
      <select id="rappel-bible"><option value="off">Désactivé</option>${Array.from({ length: 18 }, (_, i) => i + 5).map((h) => `<option value="${h}">à ${h} h</option>`).join('')}</select></label></div>
    <div class="liens-bible">
      <a class="carte" href="#/bible/programme">🗓 Le programme<br><span class="doux petit">les 365 lectures et ce que j'ai lu</span></a>
      ${estAdmin() || estModerateur() ? '<a class="carte" href="#/bible/suivi">👥 Suivi des lecteurs<br><span class="doux petit">qui a lu, qui n\'a pas lu</span></a>' : ''}
    </div>`;
  brancherTraduction(() => vueBible()); brancherMarque();
  dessinerMesPlans();
  $('#vj-ouvrir').onclick = () => ouvrirVersetDuJour(false);
  $('#vj-partager-bible').onclick = () => {
    const t = vj.map((v) => v.texte).join(' '), r = refPassage({ ...refVj, fin_vers: Math.min(refVj.fin_vers, vj.at(-1)?.verset || refVj.fin_vers) });
    ouvrirModale(`<div class="verset-partage"><p>« ${esc(t)} »</p><b>${esc(r)}</b></div><div class="titre-partage">Partager le verset du jour</div>${grillePartageVerset(t, r)}<button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
    brancherPartageVerset($('#modale'), t, r);
  };
  statsVerset(auj).then((s) => { const z = $('#vj-stats-bible'); if (z) z.textContent = texteStatsVerset(s); });
  (async () => {
    const [{ data: mr }, { data: rg }] = await Promise.all([sb.from('bible_rappels').select('actif, heure').eq('profil_id', etat.session.user.id).maybeSingle(), sb.from('bible_reglages').select('heure_rappel').eq('id', 1).maybeSingle()]);
    const sel = $('#rappel-bible'); if (!sel) return;
    sel.value = mr && !mr.actif ? 'off' : String(mr?.heure || rg?.heure_rappel || 19);
    sel.onchange = async () => {
      const off = sel.value === 'off';
      const { error } = await sb.from('bible_rappels').upsert({ profil_id: etat.session.user.id, actif: !off, heure: off ? null : +sel.value, modifie_le: new Date().toISOString() });
      if (error) return erreur(error);
      toast(off ? 'Rappel désactivé' : `🔔 Rappel à ${sel.value} h, si la lecture du jour n'est pas faite`);
    };
  })();
  $('#ecrire-meditation')?.addEventListener('click', () => {
    ouvrirModale(`<h3>Méditation du ${esc(dateLongue(auj))}</h3>
      <label>Verset (ex. : Jean 3:16 ou Psaumes 23:1-4)<input id="med-ref" value="${esc(med?.reference || '')}" placeholder="Jean 3:16"></label>
      <label>Méditation<textarea id="med-texte" rows="7" placeholder="Votre méditation…">${esc(med?.meditation || '')}</textarea></label>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn secondaire" data-fermer>Annuler</button><button class="btn plein" id="med-ok">Publier</button></div>`);
    $('#med-ok').onclick = async () => {
      const ref = $('#med-ref').value.trim(); const r = lireReference(ref);
      if (!r) return toast('Verset non reconnu. Écrivez par exemple : Jean 3:16 ou Psaumes 23:1-4', true);
      const { error } = await sb.from('bible_meditations').upsert({ date_jour: auj, reference: ref, livre: r.debut_livre, chapitre: r.debut_chap, verset_debut: r.debut_vers, verset_fin: r.fin_vers, meditation: $('#med-texte').value.trim() || null, auteur_id: etat.session.user.id, modifie_le: new Date().toISOString() });
      if (error) return erreur(error);
      fermerModale(); toast('Méditation publiée'); vueBible();
    };
  });
}

async function vueBibleJour(date) {
  const auj = dateKin();
  if (date > auj) date = auj;
  const p = await programmeDuJour(date);
  if (!p || p.avant) { vue.innerHTML = `<div class="vide"><span class="grand">📖</span>${p?.avant ? 'Le programme commence le ' + esc(dateLongue(p.date_debut)) + '.' : 'Pas de lecture pour ce jour.'}<br><a class="btn secondaire petit" href="#/bible" style="margin-top:12px">Retour</a></div>`; return; }
  const [vs, lectures] = await Promise.all([versetsPassage(p), mesLecturesBible()]);
  const lu = lectures.find((l) => l.date_prevue === date);
  const ancien = (new Date(auj) - new Date(date)) / 864e5 > 60;
  vue.innerHTML = `
    <div class="lj-tete" style="--p:${Math.min(100, (p.jour / 365) * 100).toFixed(1)}%">
      <a href="#/bible" class="lj-retour">‹ Bible</a>
      <div class="lj-jour">${date === auj ? 'LECTURE DU JOUR' : 'LECTURE DU ' + esc(dateLongue(date).toUpperCase())}</div>
      <h1 class="lj-ref">${esc(refPassage(p))}</h1>
      ${choixTraduction()}
      <div class="lj-rond" title="Jour ${p.jour} sur 365"><div><b>${p.jour}</b><span>/365</span></div></div>
    </div>
    <div id="zone-partenaire-bible"></div>
    <div class="barre-ecoute lj-audio">
      <div class="lj-l1"><button class="btn plein" id="btn-ecouter-bible">🔊 Écouter</button><button class="btn secondaire petit cache" id="btn-pause-bible">⏸ Pause</button><button class="lien-bouton petit cache" id="btn-debut-bible">↺ Depuis le début</button></div>
      <div class="lj-jauge"><i></i></div>
      <div class="lj-l2"><span class="doux petit nb-versets">${p.nb_versets} versets · ≈ ${Math.max(1, Math.round(p.nb_versets * 9 / 60))} min</span></div>
      <div class="lj-l3"><button class="lj-puce" id="btn-voix-bible">👩 Voix de femme</button><select id="bible-musique" class="lj-puce" title="Musique sous la lecture"><option value="quietseas">🎵 Quiet Seas</option><option value="aucune">🔇 Sans musique</option><option value="radio">🎵 Radio chrétienne</option><option value="mongongo">🎵 Titres MongongoWay</option></select></div>
    </div>
    <div class="lj-suivi"><div class="ljs-in" aria-live="polite">
      <div class="ljs-l1"><span class="ljs-ref">📖 ${esc(refPassage(p))}</span><span class="ljs-info"></span>
        <button type="button" class="ljs-btn" data-ljs="ecouter" aria-label="Écouter">🔊</button><button type="button" class="ljs-btn cache" data-ljs="pause" aria-label="Pause">⏸</button><button type="button" class="ljs-btn cache" data-ljs="stop" aria-label="Arrêter">⏹</button></div>
      <div class="lj-jauge"><i></i></div></div></div>
    <article class="texte-bible lj-texte">${htmlVersets(vs, true)}</article>
    <div class="carte fin-lecture">
      ${lu ? `<div class="lu-ok">✓ Lu le ${esc(new Date(lu.lu_le).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}${lu.a_temps ? '' : ' <span class="doux petit">(rattrapage)</span>'}</div>
        <button class="lien-bouton petit" id="annuler-lu">Annuler</button>`
      : ancien ? '<div class="doux">Cette lecture date de plus de 60 jours : elle ne peut plus être marquée.</div>'
      : `<button class="btn plein" id="marquer-lu">✓ J'ai lu ${date === auj ? 'la lecture d\'aujourd\'hui' : 'cette lecture (rattrapage)'}</button>`}
    </div>`;
  brancherTraduction(() => vueBibleJour(date));
  mentionBiblePartenaire($('#zone-partenaire-bible'));
  demarrerEcoutePage(); brancherMarque(); brancherChoixMusique();
  brancherSuiviLecture();
  $('#marquer-lu')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const { error } = await sb.rpc('marquer_lecture_bible', { p_date: date });
    if (error) { e.target.disabled = false; return erreur(error); }
    toast('✓ Lecture enregistrée. Que Dieu vous bénisse !'); vueBibleJour(date); majLigneBibleAccueil();
  });
  $('#annuler-lu')?.addEventListener('click', async () => {
    if (!confirm('Annuler le « lu » de cette lecture ?')) return;
    const { error } = await sb.from('bible_lectures').delete().eq('profil_id', etat.session.user.id).eq('date_prevue', date);
    if (error) return erreur(error);
    vueBibleJour(date);
  });
}

async function vueBibleChapitre(livre, chap) {
  if (!livre) {
    // Livres rangés par familles, en tuiles régulières (nom + nombre de chapitres)
    const en = bible.trad === 'kjv';
    const FAMILLES = [
      ['AT', '📜', en ? 'Pentateuch' : 'Pentateuque', 1, 5, 'f1'], ['AT', '🏛', en ? 'Historical books' : 'Livres historiques', 6, 17, 'f2'],
      ['AT', '🎶', en ? 'Poetry & wisdom' : 'Poétiques et sagesse', 18, 22, 'f3'], ['AT', '🔥', en ? 'Major prophets' : 'Grands prophètes', 23, 27, 'f4'],
      ['AT', '📯', en ? 'Minor prophets' : 'Petits prophètes', 28, 39, 'f5'], ['NT', '✝️', en ? 'Gospels' : 'Évangiles', 40, 43, 'f6'],
      ['NT', '🕊', en ? 'History' : 'Histoire de l\'Église', 44, 44, 'f7'], ['NT', '✉️', en ? 'Letters of Paul' : 'Épîtres de Paul', 45, 57, 'f8'],
      ['NT', '📨', en ? 'General letters' : 'Épîtres générales', 58, 65, 'f9'], ['NT', '🌅', en ? 'Prophecy' : 'Prophétie', 66, 66, 'f10']];
    const tuile = (l) => `<a href="#/bible/lire/${l.num}/1" class="tuile-livre${((en ? l.nom_en : l.nom_fr) || '').length > 14 && !/ /.test(((en ? l.nom_en : l.nom_fr) || '').slice(2)) ? ' long' : ''}" data-nom="${esc(((en ? l.nom_en : l.nom_fr) || '').toLowerCase())}"><b>${esc(en ? l.nom_en : l.nom_fr).replace(/^(\d) (?=.{1,12}$)/, '$1\u00a0')}</b><span>${l.nb_chapitres} ${en ? 'ch.' : 'chap.'}</span></a>`;
    const famille = ([t, ico, nom, d, f, c]) => `<section class="famille-livres ${c}"><h4>${ico} ${esc(nom)} <span>${f - d + 1}</span></h4>
      <div class="grille-livres">${bible.livres.filter((l) => l.num >= d && l.num <= f).map(tuile).join('')}</div></section>`;
    vue.innerHTML = `<a href="#/bible" class="retour">‹ Bible</a>
      <div class="tete-bible"><h1>📚 ${en ? 'Read the Bible' : 'Lire la Bible'}</h1>${choixTraduction()}</div>
      <input id="cherche-livre" class="cherche-livre" placeholder="🔎 ${en ? 'Find a book…' : 'Trouver un livre…'}" autocomplete="off">
      <div class="testaments"><button class="actif" data-test="AT">${en ? 'Old Testament' : 'Ancien Testament'} <span>39</span></button><button data-test="NT">${en ? 'New Testament' : 'Nouveau Testament'} <span>27</span></button></div>
      <div id="livres-at">${FAMILLES.filter((x) => x[0] === 'AT').map(famille).join('')}</div>
      <div id="livres-nt" hidden>${FAMILLES.filter((x) => x[0] === 'NT').map(famille).join('')}</div>`;
    let testament = sessionStorage.getItem('mw-testament') || 'AT';
    const montrer = () => {
      $$('[data-test]').forEach((b) => b.classList.toggle('actif', b.dataset.test === testament));
      $('#livres-at').hidden = testament !== 'AT'; $('#livres-nt').hidden = testament !== 'NT';
      try { sessionStorage.setItem('mw-testament', testament); } catch (_) {}
    };
    $$('[data-test]').forEach((b) => b.onclick = () => { testament = b.dataset.test; $('#cherche-livre').value = ''; filtrer(''); montrer(); });
    const sansAccent = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const filtrer = (q) => {
      q = sansAccent(q.trim());
      if (q) { $('#livres-at').hidden = false; $('#livres-nt').hidden = false; $$('[data-test]').forEach((b) => b.classList.remove('actif')); }
      $$('.tuile-livre').forEach((t) => { t.hidden = !!q && !sansAccent(t.dataset.nom).includes(q); });
      $$('.famille-livres').forEach((f) => { f.hidden = !f.querySelector('.tuile-livre:not([hidden])'); });
      if (!q) montrer();
    };
    $('#cherche-livre').oninput = (e) => filtrer(e.target.value);
    montrer();
    brancherTraduction(() => vueBibleChapitre(0));
    return;
  }
  const l = bible.livres.find((x) => x.num === livre); if (!l) { location.hash = '#/bible/lire'; return; }
  chap = Math.min(Math.max(1, chap), l.nb_chapitres);
  const { data: vs, error } = await sb.from('bible_versets').select('livre, chapitre, verset, texte').eq('traduction', bible.trad).eq('livre', livre).eq('chapitre', chap).order('verset');
  if (error) throw error;
  const prec = chap > 1 ? `#/bible/lire/${livre}/${chap - 1}` : livre > 1 ? `#/bible/lire/${livre - 1}/${bible.livres[livre - 2].nb_chapitres}` : null;
  const suiv = chap < l.nb_chapitres ? `#/bible/lire/${livre}/${chap + 1}` : livre < 66 ? `#/bible/lire/${livre + 1}/1` : null;
  vue.innerHTML = `<a href="#/bible/lire" class="retour">‹ Livres</a>
    <div class="tete-bible"><h1>${esc(nomLivre(livre))} ${chap}</h1>${choixTraduction()}</div>
    ${bandeauMarque()}
    <div class="chapitres-bible">${Array.from({ length: l.nb_chapitres }, (_, i) => `<a href="#/bible/lire/${livre}/${i + 1}" class="${i + 1 === chap ? 'actif' : ''}">${i + 1}</a>`).join('')}</div>
    <div class="barre-ecoute"><button class="btn secondaire petit" id="btn-ecouter-bible">🔊 Écouter</button><button class="btn secondaire petit cache" id="btn-pause-bible">⏸ Pause</button><button class="btn secondaire petit" id="btn-voix-bible">👩 Voix de femme</button><button class="lien-bouton petit cache" id="btn-debut-bible">↺ Depuis le début</button><select id="bible-musique" title="Musique sous la lecture"><option value="quietseas">🎵 Quiet Seas</option><option value="aucune">🔇 Sans musique</option><option value="radio">🎵 Radio chrétienne</option><option value="mongongo">🎵 Titres MongongoWay</option></select><span class="doux petit nb-versets"></span></div>
    <article class="texte-bible" ${suiv ? `data-suivant="${suiv}"` : ''}>${htmlVersets(vs)}</article>
    <div class="nav-chapitres">${prec ? `<a class="btn secondaire" href="${prec}">‹ Précédent</a>` : '<span></span>'}${suiv ? `<a class="btn secondaire" href="${suiv}">Suivant ›</a>` : ''}</div>`;
  brancherTraduction(() => vueBibleChapitre(livre, chap));
  demarrerEcoutePage(); brancherMarque(); brancherChoixMusique();
  vue.querySelector('.chapitres-bible .actif')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  // Lecture audio en cours : on enchaîne sur ce chapitre
  if (lectureVocale.enchainement) {
    lectureVocale.enchainement = false;
    if (lectureVocale.active) { toast(`▶ ${nomLivre(livre)} ${chap}`); scrollTo(0, 0); ecouterVersets(true); }
    setTimeout(() => { lectureVocale.cibleHash = null; }, 1500);
  }
}

async function vueBibleProgramme() {
  const auj = dateKin();
  const [{ data: prog, error }, { data: reg }, lectures] = await Promise.all([sb.from('bible_programme').select('*').order('jour'), sb.from('bible_reglages').select('date_debut').eq('id', 1).maybeSingle(), mesLecturesBible()]);
  if (error) throw error;
  if (!reg) { vue.innerHTML = '<div class="vide">Le programme de lecture n\'est pas encore configuré.</div>'; return; }
  const debut = new Date(reg.date_debut + 'T12:00:00Z');
  const ecoule = Math.floor((new Date(auj + 'T12:00:00Z') - debut) / 864e5);
  const cycle = ecoule >= 0 ? Math.floor(ecoule / 365) : 0;
  const lus = new Set(lectures.map((l) => l.date_prevue));
  vue.innerHTML = `<a href="#/bible" class="retour">‹ Bible</a>
    <h1>🗓 Programme Genèse → Apocalypse</h1>
    <p class="doux petit">365 lectures. Début : ${esc(dateLongue(reg.date_debut))}. ✓ = lu · le jour en or = aujourd'hui.</p>
    <div class="liste-programme">${prog.map((p) => {
      const d = new Date(+debut + ((cycle * 365) + p.jour - 1) * 864e5).toISOString().slice(0, 10);
      const etatJ = lus.has(d) ? 'lu' : d === auj ? 'auj' : d < auj ? 'manque' : '';
      return `<a class="ligne-prog ${etatJ}" ${d <= auj ? `href="#/bible/jour/${d}"` : ''}><span class="lp-j">${p.jour}</span><span class="lp-r">${esc(refPassage(p))}<br><span class="doux petit">${esc(dateLongue(d))}</span></span><span class="lp-e">${etatJ === 'lu' ? '✓' : etatJ === 'auj' ? '●' : ''}</span></a>`;
    }).join('')}</div>`;
  vue.querySelector('.ligne-prog.auj')?.scrollIntoView({ block: 'center' });
}

async function vueBibleSuivi(date) {
  if (!estAdmin() && !estModerateur()) { location.hash = '#/bible'; return; }
  const auj = dateKin(); date = date && date <= auj ? date : auj;
  let periode = +(sessionStorage.getItem('mw-suivi-periode') || 30);
  const [{ data, error }, p, { data: reg }] = await Promise.all([sb.rpc('suivi_lecture_bible', { p_date: date, p_jours: periode }), programmeDuJour(date), sb.from('bible_reglages').select('date_debut, heure_rappel').eq('id', 1).maybeSingle()]);
  if (error) throw error;
  const ont = data.filter((m) => m.lu_ce_jour).sort((a, b) => new Date(a.lu_le) - new Date(b.lu_le));
  const pas = data.filter((m) => !m.lu_ce_jour).sort((a, b) => a.jours_lus - b.jours_lus || a.nom.localeCompare(b.nom, 'fr'));
  const ligne = (m) => `<div class="ligne-suivi">
      <div><b>${esc(m.nom)}</b><br><span class="doux petit">${m.jours_lus}/${m.jours_prevus} jours lus · série ${m.serie}${m.derniere_lecture ? ' · dernière : ' + esc(new Date(m.derniere_lecture + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) : ' · jamais'}</span>
        <div class="jauge"><span style="width:${m.jours_prevus ? Math.round(100 * m.jours_lus / m.jours_prevus) : 0}%"></span></div></div>
      <div class="ls-d">${m.lu_ce_jour ? `<span class="ok">✓ ${esc(new Date(m.lu_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}</span>${m.a_temps ? '' : '<br><span class="doux petit">rattrapé</span>'}` : `<a class="lien-bouton petit" href="#/messages/${m.profil_id}">✉ Encourager</a>`}</div></div>`;
  vue.innerHTML = `<a href="#/bible" class="retour">‹ Bible</a>
    <h1>👥 Suivi de la lecture</h1>
    <div class="filtres-suivi">
      <label>Jour <input type="date" id="suivi-date" value="${date}" max="${auj}" min="${reg.date_debut}"></label>
      <label>Période <select id="suivi-periode">${[7, 30, 90, 365].map((n) => `<option value="${n}" ${n === periode ? 'selected' : ''}>${n} jours</option>`).join('')}</select></label>
    </div>
    ${p && !p.avant ? `<p class="doux petit">Lecture du jour ${p.jour} : <b>${esc(refPassage(p))}</b></p>` : ''}
    <div class="chiffres-suivi"><div><b>${ont.length}</b><span>ont lu</span></div><div><b>${pas.length}</b><span>n'ont pas lu</span></div><div><b>${data.length ? Math.round(100 * ont.length / data.length) : 0} %</b><span>des membres</span></div></div>
    <h3>✓ Ont lu (${ont.length})</h3>${ont.map(ligne).join('') || '<p class="doux">Personne pour le moment.</p>'}
    <h3>✗ N'ont pas lu (${pas.length}) <span class="doux petit">· ceux qui lisent le moins en premier</span></h3>${pas.map(ligne).join('') || '<p class="doux">Tout le monde a lu 🎉</p>'}
    ${estAdmin() ? `<div class="carte" style="margin-top:18px"><b>Début du programme</b><p class="doux petit">Jour 1 (Genèse 1) : ${esc(dateLongue(reg.date_debut))}. Changer cette date décale tout le programme.</p>
      <input type="date" id="suivi-debut" value="${reg.date_debut}"> <button class="btn secondaire petit" id="suivi-debut-ok">Enregistrer</button></div>
    <div class="carte"><b>🔔 Rappel quotidien</b><p class="doux petit">Heure par défaut du rappel envoyé à ceux qui n'ont pas encore lu (chaque membre peut choisir la sienne ou le désactiver).</p>
      <select id="suivi-heure">${Array.from({ length: 18 }, (_, i) => i + 5).map((h) => `<option value="${h}" ${h === reg.heure_rappel ? 'selected' : ''}>${h} h</option>`).join('')}</select></div>` : ''}`;
  if ($('#suivi-heure')) $('#suivi-heure').onchange = async (e) => {
    const { error: er } = await sb.from('bible_reglages').update({ heure_rappel: +e.target.value, modifie_le: new Date().toISOString() }).eq('id', 1);
    if (er) return erreur(er);
    toast(`Rappel par défaut : ${e.target.value} h`);
  };
  $('#suivi-date').onchange = (e) => { location.hash = '#/bible/suivi/' + e.target.value; };
  $('#suivi-periode').onchange = (e) => { sessionStorage.setItem('mw-suivi-periode', e.target.value); vueBibleSuivi(date); };
  if ($('#suivi-debut-ok')) $('#suivi-debut-ok').onclick = async () => {
    const v = $('#suivi-debut').value; if (!v) return;
    if (!confirm(`Le jour 1 (Genèse 1) sera le ${dateLongue(v)}. Tout le programme sera décalé. Continuer ?`)) return;
    const { error: e } = await sb.from('bible_reglages').update({ date_debut: v, modifie_le: new Date().toISOString() }).eq('id', 1);
    if (e) return erreur(e);
    toast('Date de début enregistrée'); vueBibleSuivi(date);
  };
}

// Ligne fine sur l'Accueil : la lecture du jour (✓ quand elle est faite)
// 📜 Lecture du jour : un bouton fixe dans la barre Actualités · Événements · Directs
const lectureFil = { href: '', fait: false, titre: '' };
function boutonLectureFil() {
  if (!lectureFil.href) return '<a class="loupe-fil lecture-fil" hidden></a>';
  return `<a class="loupe-fil lecture-fil ${lectureFil.fait ? 'fait' : ''}" href="${lectureFil.href}" title="${esc(lectureFil.fait ? 'Lecture du jour faite' : 'Lecture du jour : ' + lectureFil.titre)}" aria-label="Lecture du jour">📜${lectureFil.fait ? '<i>✓</i>' : '<i class="a-faire"></i>'}</a>`;
}
async function majLigneBibleAccueil(zone = document.getElementById('zone-bible-accueil')) {
  if (!zone || !etat.session) return;
  // Une seule rangée de raccourcis, qui défile sur le côté : Bible · Communions · Lecture du jour · Enseignement
  const raccourci = '<a class="raccourci-bible" href="#/bible" aria-label="Ouvrir la Bible">📖 Bible</a><a class="raccourci-bible raccourci-communions" href="#/communions" aria-label="Trouver une communion de maisonnée">🏠 Communions</a>';
  if (!zone.querySelector('.raccourci-bible')) zone.innerHTML = `<div class="rangee-bible-accueil">${raccourci}</div>`;
  let lecture = '', ens = '';
  await Promise.all([
    (async () => {
      try {
        await livresBible();
        const auj = dateKin();
        const [p, { data: lu }] = await Promise.all([programmeDuJour(auj), sb.from('bible_lectures').select('date_prevue').eq('profil_id', etat.session.user.id).eq('date_prevue', auj).maybeSingle()]);
        if (p && !p.avant) Object.assign(lectureFil, { href: `#/bible/jour/${auj}`, fait: !!lu, titre: refPassage(p) });
        else Object.assign(lectureFil, { href: '', fait: false, titre: '' });
        document.querySelectorAll('.onglets-fil .lecture-fil').forEach((b) => { b.outerHTML = boutonLectureFil(); });
      } catch (_) {}
    })(),
    (async () => {
      try {
        const { data: arts } = await sb.from('artistes').select('id').eq('enseignements', true).limit(1);
        const a = arts?.[0]; if (!a) return;
        ens = `<a class="puce-accueil ens" href="#/enseignements/${a.id}">🎓 Enseignement</a>`;   // pas de badge « NOUVEAU » : la notification suffit
      } catch (_) {}
    })()]);
  if (!zone.isConnected) return;
  // Un enseignement nouveau passe juste après la Bible pour être vu tout de suite
  const nouveauEns = ens.includes('NOUVEAU');
  zone.innerHTML = `<div class="rangee-bible-accueil">${nouveauEns ? raccourci.replace('</a><a', '</a>' + ens + '<a') : raccourci}${lecture}${nouveauEns ? '' : ens}</div>`;
}

// ───────────── Verset du jour : fenêtre à la 1re ouverture de la journée, bouton OK (lecteurs), j'aime, commentaires ─────────────
// Verset du jour : celui de la méditation de l'administrateur, sinon un verset choisi d'après la date
async function versetDuJourDonnees(auj, med) {
  let refVj = med ? lireReference(med.reference) : null;
  if (!refVj) { const n = Math.floor(new Date(auj + 'T12:00:00Z') / 864e5) % VERSETS_DU_JOUR.length; const [l, c, a, b] = VERSETS_DU_JOUR[n]; refVj = { debut_livre: l, debut_chap: c, debut_vers: a, fin_livre: l, fin_chap: c, fin_vers: b }; }
  const vj = await versetsPassage(refVj);
  return { refVj, vj };
}
async function statsVerset(d) {
  const { data, error } = await sb.rpc('verset_jour_stats', { p_date: d });
  if (error) { console.warn(error); return null; }
  const s = data?.[0]; if (!s) return null;
  return { lecteurs: +s.lecteurs || 0, jaimes: +s.jaimes || 0, commentaires: +s.commentaires || 0, moi_lu: !!s.moi_lu, moi_aime: !!s.moi_aime };
}
const pluriel = (n, un, plus) => `${n} ${n > 1 ? plus : un}`;
const texteStatsVerset = (s) => s ? `👁 ${pluriel(s.lecteurs, 'lecteur', 'lecteurs')} · ♥ ${s.jaimes} · 💬 ${s.commentaires}` : '';
const cleVerset = () => 'mw-vj-' + (etat.session?.user.id || '');
const versetMarque = (auj) => { try { return localStorage.getItem(cleVerset()) === auj; } catch (_) { return false; } };
const marquerVerset = (auj) => { try { localStorage.setItem(cleVerset(), auj); } catch (_) {} };
let vjChargement = false;

// À l'ouverture de l'app (et au retour dans l'app un nouveau jour) : le verset s'affiche tant qu'on n'a pas appuyé sur OK aujourd'hui
async function verifierVersetDuJour(apres = null, essai = 0) {
  const suite = () => { if (apres) setTimeout(apres, 800); };
  try {
    if (!etat.session || location.hash.startsWith('#/connexion')) return suite();
    const auj = dateKin();
    if (versetMarque(auj)) return suite();
    // Logo d'ouverture ou autre fenêtre à l'écran : on attend qu'ils se ferment
    if (document.getElementById('ouverture') || !$('#modale').classList.contains('cache')) {
      if (essai < 40) setTimeout(() => verifierVersetDuJour(apres, essai + 1), 1000); else suite();
      return;
    }
    const s = await statsVerset(auj);
    if (!s) return suite();                          // pas de réseau : on réessaiera à la prochaine ouverture
    if (s.moi_lu) { marquerVerset(auj); return suite(); }   // déjà lu sur un autre téléphone
    await ouvrirVersetDuJour(true, apres);
  } catch (e) { console.warn(e); suite(); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && etat.session) setTimeout(() => verifierVersetDuJour(), 1200); });

async function ouvrirVersetDuJour(auto = false, apres = null) {
  if (vjChargement || ($('#vj-ok') && !$('#modale').classList.contains('cache'))) return;   // déjà affiché
  vjChargement = true;
  const uid = etat.session.user.id, auj = dateKin();
  let med, refVj, vj, s;
  try {
    await livresBible();
    ({ data: med } = await sb.from('bible_meditations').select('*').eq('date_jour', auj).maybeSingle());
    ({ refVj, vj } = await versetDuJourDonnees(auj, med));
    s = (await statsVerset(auj)) || { lecteurs: 0, jaimes: 0, commentaires: 0, moi_lu: false, moi_aime: false };
  } catch (e) { console.warn(e); } finally { vjChargement = false; }
  if (!vj?.length) { if (auto && apres) apres(); return; }
  ouvrirModale(`<div class="vj-fenetre">
    <div class="doux petit">📖 VERSET DU JOUR · ${esc(dateLongue(auj))}</div>
    <blockquote class="vj-texte">${vj.map((v) => esc(v.texte)).join(' ')}</blockquote>
    <div class="vj-ref">${esc(refPassage({ ...refVj, fin_vers: Math.min(refVj.fin_vers, vj.at(-1)?.verset || refVj.fin_vers) }))}</div>
    ${med?.meditation ? `<details class="meditation"><summary><b>Méditation</b></summary><p>${esc(med.meditation).replace(/\n/g, '<br>')}</p></details>` : ''}
    <div class="vj-actions"><button class="jaime-com" id="vj-jaime" type="button"></button><button class="btn secondaire petit" id="vj-partager" type="button">📤 Partager</button><span id="vj-lecteurs" class="doux petit"></span></div>
    <div id="vj-zone-partage" class="cache"></div>
    <div id="vj-coms" class="vj-coms"><div class="doux petit">Chargement des commentaires…</div></div>
    <form class="form-commentaire" id="vj-form"><textarea class="zone-ecrire" rows="1" maxlength="500" placeholder="Commenter le verset…"></textarea><button class="btn petit" type="submit">Envoyer</button></form>
    <button class="btn plein vj-ok" id="vj-ok" type="button">OK</button>
  </div>`);
  if (auto) $('#modale').classList.add('obligatoire');   // ouverture automatique : on ferme avec OK

  const majStats = () => {
    const b = $('#vj-jaime'); if (!b) return;
    b.classList.toggle('aime', s.moi_aime); b.setAttribute('aria-pressed', s.moi_aime);
    b.title = s.moi_aime ? 'Je n\'aime plus' : 'J\'aime ce verset';
    b.innerHTML = `${s.moi_aime ? '♥' : '♡'}<span>${s.jaimes || ''}</span>`;
    $('#vj-lecteurs').textContent = `👁 ${pluriel(s.lecteurs, 'lecteur', 'lecteurs')} aujourd'hui${s.moi_lu ? ' · ✓ vous l\'avez lu' : ''}`;
    $('#vj-ok').textContent = s.moi_lu ? 'Fermer' : '✓ OK, j\'ai lu';
  };
  majStats();
  const texteVj = vj.map((v) => v.texte).join(' ');
  const refVjTxt = refPassage({ ...refVj, fin_vers: Math.min(refVj.fin_vers, vj.at(-1)?.verset || refVj.fin_vers) });
  $('#vj-partager').onclick = () => {
    const z = $('#vj-zone-partage');
    if (!z.classList.contains('cache')) { z.classList.add('cache'); return; }
    z.innerHTML = grillePartageVerset(texteVj, refVjTxt);
    z.classList.remove('cache');
    brancherPartageVerset(z, texteVj, refVjTxt);
  };

  $('#vj-jaime').onclick = async () => {
    const b = $('#vj-jaime'); b.disabled = true;
    const { error } = s.moi_aime
      ? await sb.from('verset_jour_jaimes').delete().eq('date_jour', auj).eq('profil_id', uid)
      : await sb.from('verset_jour_jaimes').insert({ date_jour: auj, profil_id: uid });
    b.disabled = false;
    if (error && error.code !== '23505') return erreur(error);
    s.moi_aime = !s.moi_aime; s.jaimes = Math.max(0, s.jaimes + (s.moi_aime ? 1 : -1)); majStats();
  };

  const chargerComs = async () => {
    const z = $('#vj-coms'); if (!z) return;
    const { data, error } = await sb.from('verset_jour_commentaires').select('id, contenu, cree_le, modifie_le, profil_id, profils!profil_id(nom_complet, photo_path)')
      .eq('date_jour', auj).order('cree_le', { ascending: true }).limit(300);
    if (error) { z.innerHTML = ''; return erreur(error); }
    const coms = data || []; s.commentaires = coms.length;
    z.innerHTML = coms.length ? `<div class="doux petit vj-coms-titre">💬 ${pluriel(coms.length, 'commentaire', 'commentaires')}</div>` + coms.map((c) => {
      const aMoi = c.profil_id === uid;
      return `<div class="commentaire vj-com" data-c="${c.id}">
        <div class="com-tete">${avatar(c.profils?.nom_complet, c.profils?.photo_path)}<span class="auteur">${esc(c.profils?.nom_complet || 'Membre')}</span>
          <span class="date">${momentPrecis(c.cree_le)}${c.modifie_le ? ' · modifié' : ''}</span></div>
        <p class="com-texte">${texteRiche(c.contenu)}</p>
        ${aMoi || estAdmin() || estModerateur() ? `<div class="com-actions">
          ${aMoi && modifiable(c.cree_le) ? `<button class="lien-bouton petit" type="button" data-vj-modif="${c.id}" title="Modifiable pendant 10 minutes">Modifier</button>` : ''}
          <button class="lien-bouton petit" type="button" style="color:var(--doux)" data-vj-suppr="${c.id}">Supprimer</button></div>` : ''}
      </div>`;
    }).join('') : '<div class="doux petit">Soyez le premier à commenter ce verset.</div>';
    z.querySelectorAll('[data-vj-modif]').forEach((b) => b.onclick = async () => {
      const c = coms.find((x) => x.id === b.dataset.vjModif); if (!c) return;
      if (!modifiable(c.cree_le)) return toast('Le délai de 10 minutes est passé.', true);
      const t = prompt(`Modifier votre commentaire (encore ${minutesRestantes(c.cree_le)} min)`, c.contenu);
      if (t == null || !t.trim() || t.trim() === c.contenu) return;
      const { error: e2 } = await sb.from('verset_jour_commentaires').update({ contenu: t.trim().slice(0, 500), modifie_le: new Date().toISOString() }).eq('id', c.id);
      if (e2) return erreur(e2);
      chargerComs();
    });
    z.querySelectorAll('[data-vj-suppr]').forEach((b) => b.onclick = async () => {
      if (!confirm('Supprimer ce commentaire ?')) return;
      const { error: e2 } = await sb.from('verset_jour_commentaires').delete().eq('id', b.dataset.vjSuppr);
      if (e2) return erreur(e2);
      chargerComs();
    });
  };
  chargerComs();

  // Envoie le commentaire écrit (renvoie false en cas d'échec)
  const envoyer = async () => {
    const t = $('#vj-form textarea'), contenu = t?.value.trim();
    if (!contenu) return true;
    const btn = $('#vj-form button'); btn.disabled = true;
    const { error } = await sb.from('verset_jour_commentaires').insert({ date_jour: auj, profil_id: uid, contenu: contenu.slice(0, 500) });
    btn.disabled = false;
    if (error) { erreur(error); return false; }
    t.value = ''; await chargerComs(); return true;
  };
  $('#vj-form').onsubmit = async (e) => { e.preventDefault(); await envoyer(); };

  $('#vj-ok').onclick = async () => {
    if (!(await envoyer())) return;   // un commentaire écrit mais pas envoyé part avec le OK
    const b = $('#vj-ok'); b.disabled = true;
    let rang = 0;
    if (!s.moi_lu) {
      const { error } = await sb.from('verset_jour_lecteurs').insert({ date_jour: auj, profil_id: uid });
      if (error && error.code !== '23505') { b.disabled = false; return erreur(error); }
      rang = (await statsVerset(auj))?.lecteurs || 0;
    }
    marquerVerset(auj);
    fermerModale();
    if (rang) toast(`✓ Merci ! Vous êtes le ${rang === 1 ? '1er' : rang + 'ᵉ'} lecteur du verset aujourd'hui.`);
    const zb = $('#vj-stats-bible'); if (zb) statsVerset(auj).then((x) => { if (x && zb.isConnected) zb.textContent = texteStatsVerset(x); });
    if (auto && apres) setTimeout(apres, 800);
  };
}

// ───────────── Courtes vidéos dans Actualités et Événements ─────────────
// Réduction automatique dans le téléphone (720p, environ 1,2 Mb/s) quand la vidéo est lourde, puis envoi.
const VIDEO_DIRECTE_MAX = 6 * 1024 * 1024;    // en dessous, une vidéo MP4/WebM part telle quelle (réseaux mobiles lents)
const VIDEO_DUREE_MAX = 180;                   // courte vidéo : 3 minutes au plus
const urlVideoPub = (chemin) => chemin ? sb.storage.from('videos-pub').getPublicUrl(chemin).data.publicUrl : '';
function dureeVideo(fichier) {
  return new Promise((ok) => {
    const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
    const url = URL.createObjectURL(fichier);
    v.onloadedmetadata = () => { const d = v.duration, l = v.videoWidth, h = v.videoHeight; URL.revokeObjectURL(url); ok({ d, l, h }); };
    v.onerror = () => { URL.revokeObjectURL(url); ok({ d: NaN, l: 0, h: 0 }); };
    v.src = url;
  });
}
function formatEnregistrement() {
  const choix = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return choix.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || null;
}
// Réencode la vidéo en la rejouant en silence (durée réelle de la vidéo), en 720p au plus
function reduireVideo(fichier, infos, progres, couperA = 0) {
  return new Promise((ok, ko) => {
    const format = formatEnregistrement();
    if (!format) return ko(new Error('Ce téléphone ne sait pas réduire les vidéos. Choisissez une vidéo de moins de 20 Mo.'));
    const echelle = Math.min(1, 1280 / Math.max(infos.l, infos.h), 720 / Math.min(infos.l, infos.h));
    const L = Math.max(2, Math.round(infos.l * echelle / 2) * 2), H = Math.max(2, Math.round(infos.h * echelle / 2) * 2);
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto';
    const url = URL.createObjectURL(fichier); v.src = url;
    const toile = document.createElement('canvas'); toile.width = L; toile.height = H;
    const ctx = toile.getContext('2d');
    let ac, flux, rec, morceaux = [], fini = false;
    const nettoyer = () => { fini = true; try { ac?.close(); } catch (_) {} URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); };
    v.onerror = () => { nettoyer(); ko(new Error('Vidéo illisible sur ce téléphone.')); };
    v.oncanplay = async () => {
      v.oncanplay = null;
      try {
        flux = toile.captureStream(30);
        try {   // le son passe par Web Audio : il est enregistré sans sortir du haut-parleur
          ac = new (window.AudioContext || window.webkitAudioContext)();
          const source = ac.createMediaElementSource(v), dest = ac.createMediaStreamDestination();
          source.connect(dest); dest.stream.getAudioTracks().forEach((p) => flux.addTrack(p));
        } catch (_) { /* vidéo sans son */ }
        rec = new MediaRecorder(flux, { mimeType: format, videoBitsPerSecond: 900000, audioBitsPerSecond: 96000 });
        rec.ondataavailable = (e) => { if (e.data?.size) morceaux.push(e.data); };
        rec.onstop = () => { const type = format.split(';')[0]; const blob = new Blob(morceaux, { type }); nettoyer(); ok({ blob, type, ext: type === 'video/mp4' ? 'mp4' : 'webm' }); };
        const fin = couperA && infos.d > couperA ? couperA : (infos.d || 1);
        let arrete = false;
        const arreter = () => { if (arrete) return; arrete = true; progres(1); v.pause(); setTimeout(() => rec.state !== 'inactive' && rec.stop(), 150); };
        const dessiner = () => {
          if (fini || arrete) return;
          ctx.drawImage(v, 0, 0, L, H);
          progres(Math.min(1, v.currentTime / fin));
          if (couperA && v.currentTime >= couperA) return arreter();   // on ne garde que le début
          if (!v.ended) (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(dessiner) : requestAnimationFrame(dessiner));
        };
        v.onended = arreter;
        rec.start(1000);
        await v.play();
        dessiner();
      } catch (e) { nettoyer(); ko(e); }
    };
  });
}
// Découpe une vidéo en séquences de « duree » secondes (au plus « max » séquences), en une seule lecture silencieuse.
// Renvoie [{ blob, type, ext, duree }] dans l'ordre.
function decouperVideo(fichier, infos, progres, duree = 30, max = 5, debut = 0) {
  return new Promise((ok, ko) => {
    const format = formatEnregistrement();
    if (!format) return ko(new Error('Ce téléphone ne sait pas découper les vidéos. Choisissez une vidéo de 30 secondes au plus.'));
    const type = format.split(';')[0], ext = type === 'video/mp4' ? 'mp4' : 'webm';
    debut = Math.max(0, Math.min(debut, (infos.d || 0) - 1));
    const fin = Math.min(infos.d || 0, debut + duree * max);
    const echelle = Math.min(1, 1280 / Math.max(infos.l, infos.h), 720 / Math.min(infos.l, infos.h));
    const L = Math.max(2, Math.round(infos.l * echelle / 2) * 2), H = Math.max(2, Math.round(infos.h * echelle / 2) * 2);
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto';
    const url = URL.createObjectURL(fichier); v.src = url;
    const toile = document.createElement('canvas'); toile.width = L; toile.height = H;
    const ctx = toile.getContext('2d');
    let ac, flux, rec = null, k = 0, fini = false, arrete = false, enCours = 0;
    const res = [];
    const nettoyer = () => { fini = true; try { ac?.close(); } catch (_) {} URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); };
    const terminer = () => { if (enCours > 0) return; nettoyer(); ok(res.filter(Boolean)); };
    const demarrer = (i, t0) => {   // un enregistreur par séquence
      const morceaux = [], r = new MediaRecorder(flux, { mimeType: format, videoBitsPerSecond: 900000, audioBitsPerSecond: 96000 });
      r.ondataavailable = (e) => { if (e.data?.size) morceaux.push(e.data); };
      r.onstop = () => { const b = new Blob(morceaux, { type }); if (b.size > 2000) res[i] = { blob: b, type, ext, duree: Math.min(duree, Math.max(1, Math.min(v.currentTime, fin) - t0)) }; enCours--; if (arrete) terminer(); };
      enCours++; r.start(1000); return r;
    };
    const arreter = () => { if (arrete) return; arrete = true; progres(1); v.pause(); setTimeout(() => { if (rec?.state !== 'inactive') rec.stop(); else terminer(); }, 150); };
    v.onerror = () => { nettoyer(); ko(new Error('Vidéo illisible sur ce téléphone.')); };
    v.oncanplay = async () => {
      v.oncanplay = null;
      try {
        if (debut > 0) {   // on se place au début choisi avant d'enregistrer
          await new Promise((r) => { v.onseeked = () => { v.onseeked = null; r(); }; v.currentTime = debut; });
        }
        flux = toile.captureStream(30);
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          const source = ac.createMediaElementSource(v), dest = ac.createMediaStreamDestination();
          source.connect(dest); dest.stream.getAudioTracks().forEach((p) => flux.addTrack(p));
        } catch (_) { /* vidéo sans son */ }
        const dessiner = () => {
          if (fini || arrete) return;
          ctx.drawImage(v, 0, 0, L, H);
          const t = v.currentTime;
          progres(Math.min(1, (t - debut) / ((fin - debut) || 1)));
          if (t >= fin - 0.05) return arreter();
          if (t >= debut + (k + 1) * duree) {                 // fin d'une séquence : on enchaîne sur la suivante
            const ancien = rec; k++; rec = demarrer(k, t); ancien.stop();
          }
          if (!v.ended) (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(dessiner) : requestAnimationFrame(dessiner));
        };
        v.onended = arreter;
        rec = demarrer(0, debut);
        await v.play();
        dessiner();
      } catch (e) { nettoyer(); ko(e); }
    };
  });
}
// Prépare puis envoie la vidéo ; renvoie son chemin dans le stockage
async function envoyerVideoPub(fichier, bouton, { seau = 'videos-pub', dureeMax = VIDEO_DUREE_MAX, couper = 0 } = {}) {
  if (!fichier) return null;
  if (fichier.size > 500 * 1024 * 1024) throw new Error('Vidéo trop lourde (500 Mo max. au départ).');
  const infos = await dureeVideo(fichier);
  const aCouper = couper && infos.d > couper + 1;   // flamme : seules les premières secondes sont gardées
  if (!couper && infos.d > dureeMax + 1) throw new Error(`Vidéo trop longue : ${Math.round(infos.d)} s. ${dureeMax < 60 ? `Une flamme vidéo fait ${dureeMax} secondes au plus.` : 'Les courtes vidéos font 3 minutes au plus.'}`);
  let blob = fichier, type = fichier.type || 'video/mp4', ext = /webm/.test(type) ? 'webm' : 'mp4';
  const directe = fichier.size <= VIDEO_DIRECTE_MAX && /video\/(mp4|webm)/.test(type);
  if (!directe || aCouper) {
    let ecranAllume = null; try { ecranAllume = await navigator.wakeLock?.request('screen'); } catch (_) {}
    ouvrirModale(`<h3 style="margin-top:0">🎬 Réduction de la vidéo…</h3>
      <p class="doux petit">${aCouper ? `On garde les ${couper} premières secondes de la vidéo (${Math.round(infos.d || 0)} s au total) : comptez ${couper} s.` : `${(fichier.size / 1048576).toFixed(1).replace('.', ',')} Mo au départ. La vidéo est rejouée en silence pour être allégée : comptez sa durée (${Math.round(infos.d || 0)} s).`} Gardez l'écran allumé et restez sur cette page.</p>
      <div class="jauge" style="height:10px"><span id="jauge-video" style="width:0%"></span></div><p class="doux petit" id="txt-video" style="text-align:center">0 %</p>`);
    try {
      const r = await reduireVideo(fichier, infos, (x) => { const j = $('#jauge-video'); if (j) j.style.width = Math.round(x * 100) + '%'; const t = $('#txt-video'); if (t) t.textContent = Math.round(x * 100) + ' %'; }, aCouper ? couper : 0);
      ({ blob, type, ext } = r);
    } catch (e) {
      // Téléphone incapable de couper : une vidéo assez légère part entière, la lecture s'arrêtera à ${couper} s
      if (!(aCouper && directe)) throw e;
    } finally { try { ecranAllume?.release(); } catch (_) {} fermerModale(); }
    if (blob.size > 50 * 1024 * 1024) throw new Error('Même réduite, la vidéo dépasse 50 Mo. Choisissez une vidéo plus courte.');
    toast(`Vidéo réduite : ${(blob.size / 1048576).toFixed(1).replace('.', ',')} Mo`);
  }
  return televerserVideo(blob, type, ext, seau, bouton);
}
// Envoie une vidéo déjà prête vers le stockage ; renvoie son chemin
async function televerserVideo(blob, type, ext, seau, bouton, libelle = 'Envoi de la vidéo…') {
  if (bouton) bouton.textContent = libelle;
  const chemin = `${etat.session.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const taille = (blob.size / 1048576).toFixed(1).replace('.', ',');
  const suivre = (x) => { if (bouton) bouton.textContent = `${libelle} ${Math.round(x * 100)} % (${taille} Mo)`; };
  let { error } = await envoyerAvecProgres(seau, chemin, blob, type, suivre);
  if (error && /fetch|network|réseau/i.test(error.message)) {   // un nouvel essai automatique avant d'abandonner
    await new Promise((r) => setTimeout(r, 2000));
    ({ error } = await envoyerAvecProgres(seau, chemin, blob, type, suivre));
  }
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'La vidéo n\'a pas pu être envoyée (connexion coupée). Réessayez.' : error.message);
  return chemin;
}
// Envoi vers le stockage avec pourcentage d'avancement (le client Supabase n'en donne pas)
async function envoyerAvecProgres(seau, chemin, blob, type, progres) {
  const { data: { session } } = await sb.auth.getSession();
  return new Promise((ok) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${SUPABASE_URL}/storage/v1/object/${seau}/${chemin}`);
    x.setRequestHeader('Authorization', `Bearer ${session?.access_token || SUPABASE_CLE}`);
    x.setRequestHeader('apikey', SUPABASE_CLE);
    x.setRequestHeader('x-upsert', 'true');
    x.setRequestHeader('Content-Type', type);
    x.timeout = 15 * 60 * 1000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) progres(e.loaded / e.total); };
    x.onload = () => ok(x.status >= 200 && x.status < 300 ? { error: null } : { error: new Error((() => { try { return JSON.parse(x.responseText).message; } catch (_) { return 'Erreur ' + x.status; } })()) });
    x.onerror = () => ok({ error: new Error('network') });
    x.ontimeout = () => ok({ error: new Error('network') });
    progres(0); x.send(blob);
  });
}
// Champ « 🎬 Vidéo » d'un formulaire (une vidéo par publication, aperçu et ✕)
function selecteurVideo(input, apercu) {
  let choisie = null, enCours = Promise.resolve();
  input.onchange = () => { enCours = preparer(); };
  const preparer = async () => {
    const f = input.files?.[0] || null;
    if (!f) return;
    apercu.innerHTML = '<p class="doux petit">Préparation de la vidéo…</p>';
    // Android peut retirer l'accès au fichier de la galerie : on le copie tout de suite en mémoire (jusqu'à 150 Mo)
    let type = f.type || (/\.webm$/i.test(f.name) ? 'video/webm' : /\.mov$/i.test(f.name) ? 'video/quicktime' : 'video/mp4');
    try { choisie = f.size <= 150 * 1024 * 1024 ? new File([await f.arrayBuffer()], f.name || 'video.mp4', { type }) : f; }
    catch (_) { choisie = null; apercu.innerHTML = ''; return toast('Impossible de lire cette vidéo. Choisissez-la de nouveau.', true); }
    apercu.innerHTML = `<div class="apercu-vid-pub"><video src="${URL.createObjectURL(choisie)}" muted playsinline preload="metadata"></video><button type="button" class="retirer-video" title="Retirer">✕</button><span class="doux petit">${(choisie.size / 1048576).toFixed(1).replace('.', ',')} Mo${choisie.size > VIDEO_DIRECTE_MAX || !/video\/(mp4|webm)/.test(type) ? ' · sera réduite automatiquement' : ''}</span></div>`;
    apercu.querySelector('.retirer-video')?.addEventListener('click', () => { choisie = null; apercu.innerHTML = ''; input.value = ''; });
  };
  return { fichier: async () => { await enCours; return choisie; }, vider: () => { choisie = null; apercu.innerHTML = ''; input.value = ''; } };
}
const blocVideoPub = (p) => p.video_path ? `<div class="pub-video" data-video-pub="${p.id}"><video src="${esc(urlVideoPub(p.video_path))}#t=0.5" preload="metadata" muted playsinline></video><span class="pub-video-play">▶</span></div>` : '';

// Lecteur plein écran : vidéo suivante au hasard, j'aime, commentaires. En le fermant, on retrouve le fil tel quel.
var lecteurVideos = { pool: [], vues: new Set(), courant: null, ouvert: false };
async function ouvrirLecteurVideos(p, liste) {
  lecteurVideos.pool = (liste || []).filter((x) => x.video_path && x.statut === 'publie');
  lecteurVideos.vues = new Set();
  // d'autres vidéos publiées pour varier
  sb.from('publications').select('*, profils!auteur_id(nom_complet, photo_path)').eq('statut', 'publie').not('video_path', 'is', null).order('publie_le', { ascending: false }).limit(100)
    .then(({ data }) => { (data || []).forEach((x) => { if (x.video_path && !lecteurVideos.pool.some((y) => y.id === x.id)) lecteurVideos.pool.push(x); }); });
  if (!lecteurVideos.ouvert) { history.pushState({ lecteurVideos: true }, ''); lecteurVideos.ouvert = true; }
  if (typeof fond !== 'undefined' && fond.actif) { fond.enPause = true; fond.audio?.pause(); }
  audio.pause();
  afficherVideoPlein(p);
}
function fermerLecteurVideos(depuisRetour = false) {
  const el = $('#lecteur-videos'); if (el) { el.querySelector('video')?.pause(); el.remove(); }
  document.body.classList.remove('sans-defilement');
  if (lecteurVideos.ouvert && !depuisRetour) { lecteurVideos.ouvert = false; history.back(); }
  lecteurVideos.ouvert = false;
}
window.addEventListener('popstate', () => { if (lecteurVideos.ouvert) fermerLecteurVideos(true); });
function videoAuHasard() {
  const c = lecteurVideos.courant?.id;
  let reste = lecteurVideos.pool.filter((x) => x.id !== c && !lecteurVideos.vues.has(x.id));
  if (!reste.length) { lecteurVideos.vues = new Set([c]); reste = lecteurVideos.pool.filter((x) => x.id !== c); }
  return reste[Math.floor(Math.random() * reste.length)] || null;
}
async function afficherVideoPlein(p) {
  lecteurVideos.courant = p; lecteurVideos.vues.add(p.id);
  const uid = etat.session.user.id;
  const { data: aime } = await sb.from('publication_jaimes').select('profil_id, reaction').eq('publication_id', p.id).eq('profil_id', uid).maybeSingle();
  if (aime) mesReactions.set(p.id, aime.reaction || '❤️'); else mesReactions.delete(p.id);
  let el = $('#lecteur-videos');
  if (!el) { el = document.createElement('div'); el.id = 'lecteur-videos'; document.body.appendChild(el); document.body.classList.add('sans-defilement'); }
  el.innerHTML = `
    <video src="${esc(urlVideoPub(p.video_path))}" autoplay playsinline controls controlslist="nodownload" class="lv-video"></video>
    <button class="lv-fermer" title="Retour au fil">✕</button>
    <div class="lv-infos"><b>${esc(p.profils?.nom_complet || 'Membre')}</b>${p.texte ? `<div class="lv-texte">${texteRiche(p.texte)}</div>` : ''}</div>
    <div class="lv-actions">
      <button data-lv="jaime" class="${aime ? 'aime' : ''}" title="J'aime · appui long : autres réactions"><span>${iconeJaime(p.id, !!aime, true)}</span><small data-lv-qui title="Voir qui a aimé">${p.nb_jaime || 0}</small></button>
      <button data-lv="com"><span>💬</span><small>${p.nb_commentaires || 0}</small></button>
      <button data-lv="enreg" title="Enregistrer la vidéo dans le téléphone"><span>⬇</span><small>Enregistrer</small></button>
      <button data-lv="suiv"><span>🔀</span><small>Suivante</small></button>
    </div>
    <div class="lv-coms cache"><div class="lv-coms-tete"><b>Commentaires</b><button data-lv="fermer-com">✕</button></div><div class="zone-com"></div></div>`;
  const v = el.querySelector('video');
  v.onended = () => { const s = videoAuHasard(); if (s) afficherVideoPlein(s); };
  el.querySelector('.lv-fermer').onclick = () => fermerLecteurVideos();
  // glisser vers le haut = vidéo suivante au hasard
  let y0 = null;
  v.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  v.addEventListener('touchend', (e) => { if (y0 != null && y0 - e.changedTouches[0].clientY > 80) { const s = videoAuHasard(); if (s) afficherVideoPlein(s); } y0 = null; });
  el.querySelector('.lv-actions').onclick = async (e) => {
    const b = e.target.closest('[data-lv]'); if (!b) return;
    if (b.dataset.lv === 'enreg') { const sm = b.querySelector('small'); sm.textContent = '…'; await enregistrerMedia(urlVideoPub(p.video_path), 'video'); sm.textContent = 'Enregistrer'; return; }
    if (b.dataset.lv === 'suiv') { const s = videoAuHasard(); return s ? afficherVideoPlein(s) : toast('Pas d\'autre vidéo pour le moment.'); }
    if (b.dataset.lv === 'com') { const z = el.querySelector('.lv-coms'); if (!z.classList.toggle('cache')) await chargerCommentaires(p, z.querySelector('.zone-com')); return; }
    if (b.dataset.lv === 'jaime') {
      if (e.target.closest('[data-lv-qui]')) return quiAime(p);
      b.disabled = true;
      const deja = b.classList.contains('aime');
      const r = deja ? await sb.from('publication_jaimes').delete().eq('publication_id', p.id).eq('profil_id', uid)
                     : await sb.from('publication_jaimes').insert({ publication_id: p.id, profil_id: uid, reaction: reactionAuto(p.id) });
      b.disabled = false; if (r.error) return erreur(r.error);
      if (deja) mesReactions.delete(p.id);
      p.nb_jaime = Math.max(0, (p.nb_jaime || 0) + (deja ? -1 : 1));
      b.classList.toggle('aime', !deja); b.innerHTML = `<span>${iconeJaime(p.id, !deja, true)}</span><small data-lv-qui title="Voir qui a aimé">${p.nb_jaime}</small>`;
      if (lecteurVideos.aimes) { if (deja) lecteurVideos.aimes.delete(p.id); else lecteurVideos.aimes.add(p.id); }
      // la carte du fil, en dessous, reste à jour
      const cb = document.querySelector(`#fil [data-pub="${p.id}"]`);
      if (cb) majJaime(cb, !deja, p.nb_jaime);
    }
  };
  el.querySelector('[data-lv="fermer-com"]').onclick = () => el.querySelector('.lv-coms').classList.add('cache');
}

// ───────────── Administrateur : bulle « vient de se connecter » quand un membre arrive en ligne ─────────────
var arrivees = { connus: null, minuteur: null };
async function surveillerArrivees() {
  if (!etat.session || !(estAdmin() || estModerateur()) || document.visibilityState !== 'visible') return;
  const { data, error } = await sb.rpc('membres_en_ligne');
  if (error || !data) return;
  const moi = etat.session.user.id;
  const ids = new Set(data.map((m) => m.id));
  if (arrivees.connus) {   // au premier passage, on mémorise seulement ceux déjà en ligne
    data.filter((m) => m.id !== moi && !arrivees.connus.has(m.id)).forEach((m) => bulleArrivee(m));
  }
  arrivees.connus = ids;
}
function bulleArrivee(m) {
  let pile = document.getElementById('pile-arrivees');
  if (!pile) { pile = document.createElement('div'); pile.id = 'pile-arrivees'; document.body.appendChild(pile); }
  const b = document.createElement('button');
  b.className = 'bulle-arrivee';
  b.innerHTML = `${avatar(m.nom_complet, m.photo_path)}<span><b>${esc(m.nom_complet || 'Un membre')}</b><br><span class="doux petit">🟢 vient de se connecter</span></span>`;
  b.onclick = () => { b.remove(); fenetreHistorique(m.id, m.nom_complet); };
  pile.appendChild(b);
  setTimeout(() => { b.classList.add('partir'); setTimeout(() => b.remove(), 400); }, 8000);
}
function demarrerSurveillanceArrivees() {
  clearInterval(arrivees.minuteur);
  arrivees.connus = null;
  if (!etat.session || !(estAdmin() || estModerateur())) return;
  surveillerArrivees();
  arrivees.minuteur = setInterval(surveillerArrivees, 30000);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && estAdmin()) surveillerArrivees(); });

// Espace artiste : écoutes de mes chansons — total, par album, par chanson (sans aucun nom de lecteur)
async function statsEcoutesArtiste(zone, artisteId = null) {
  const admin = !!artisteId && estAdmin();
  if (!zone) return;
  zone.innerHTML = '<div class="carte doux petit">Chargement des écoutes…</div>';
  const { data, error } = await sb.rpc('stats_ecoutes_artiste', artisteId ? { p_artiste: artisteId } : {});
  if (error || !data) { zone.innerHTML = ''; return; }
  const nb = (x) => Number(x || 0).toLocaleString('fr-FR');
  let filtre = null, tout = false;
  const dessiner = () => {
    const titres = (data.titres || []).filter((t) => !filtre || t.album === filtre);
    const vus = tout ? titres : titres.slice(0, 15);
    zone.innerHTML = `
      <h2>📊 ${admin ? 'Écoutes de l\'artiste' : 'Mes écoutes'}</h2>
      <div class="stats-art">
        <div class="carte"><b>${nb(data.lectures)}</b><span>lectures</span></div>
        ${admin ? `<button class="carte noms-lecteurs" data-noms="artiste"><b>${nb(data.lecteurs)}</b><span>lecteurs différents · voir les noms ›</span></button>` : `<div class="carte"><b>${nb(data.lecteurs)}</b><span>lecteurs différents</span></div>`}
      </div>
      <p class="doux petit">${admin ? 'Touchez un nombre de lecteurs pour voir qui écoute, et combien de fois.' : 'Les noms des lecteurs restent privés : vous voyez seulement les chiffres.'}</p>
      <h3>Par album</h3>
      <div class="liste-albums-stats">${(data.albums || []).map((al) => `
        <button class="carte ligne-stat ${filtre === al.album ? 'actif' : ''}" data-album-stat="${esc(al.album)}">
          <span style="flex:1;min-width:0"><b>${esc(al.album)}</b><div class="doux petit">${al.nb_titres} titre${al.nb_titres > 1 ? 's' : ''}</div></span>
          <span class="chiffre-stat"><b>${nb(al.lectures)}</b><small>lectures</small></span>
          ${admin ? `<span class="chiffre-stat noms-lecteurs" data-noms="album" data-album="${esc(al.album)}"><b>${nb(al.lecteurs)}</b><small>lecteurs ›</small></span>` : `<span class="chiffre-stat"><b>${nb(al.lecteurs)}</b><small>lecteurs</small></span>`}
        </button>`).join('')}</div>
      <h3>Par chanson ${filtre ? `<span class="doux petit">· ${esc(filtre)} <button class="lien-bouton petit" id="stat-tous">✕ tous les albums</button></span>` : ''}</h3>
      ${vus.map((t, i) => `
        <div class="ligne-stat titre-stat">
          <span class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</span>
          <span style="flex:1;min-width:0"><b>${esc(t.titre)}</b><div class="doux petit">${esc(t.album)}</div></span>
          <span class="chiffre-stat"><b>${nb(t.lectures)}</b><small>lectures</small></span>
          ${admin ? `<button class="chiffre-stat noms-lecteurs" data-noms="titre" data-titre="${t.id}" data-libelle="${esc(t.titre)}"><b>${nb(t.lecteurs)}</b><small>lecteurs ›</small></button>` : `<span class="chiffre-stat"><b>${nb(t.lecteurs)}</b><small>lecteurs</small></span>`}
        </div>`).join('') || '<p class="doux">Aucune chanson publiée.</p>'}
      ${titres.length > 15 ? `<button class="btn secondaire plein" id="stat-plus" style="margin-top:10px">${tout ? 'Voir moins' : `Voir les ${titres.length} chansons`}</button>` : ''}`;
    if (admin) zone.querySelectorAll('[data-noms]').forEach((x) => x.onclick = (ev) => { ev.stopPropagation(); nomsLecteurs(artisteId, x.dataset); });
    zone.querySelectorAll('[data-album-stat]').forEach((b) => b.onclick = () => { filtre = filtre === b.dataset.albumStat ? null : b.dataset.albumStat; tout = false; dessiner(); });
    zone.querySelector('#stat-tous')?.addEventListener('click', () => { filtre = null; dessiner(); });
    zone.querySelector('#stat-plus')?.addEventListener('click', () => { tout = !tout; dessiner(); });
  };
  dessiner();
}

// Administrateur : les noms des lecteurs (artiste, album ou chanson) et le nombre d'écoutes de chacun
async function nomsLecteurs(artisteId, d) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('lecteurs_ecoutes', { p_artiste: artisteId, p_album: d.noms === 'album' ? d.album : null, p_titre: d.noms === 'titre' ? d.titre : null });
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [];
  const titre = d.noms === 'album' ? `Album « ${esc(d.album)} »` : d.noms === 'titre' ? `« ${esc(d.libelle)} »` : 'Tous ses titres';
  ouvrirModale(`<h2 style="margin-top:0">👂 Lecteurs</h2>
    <p class="doux petit">${titre} · ${l.length} lecteur${l.length > 1 ? 's' : ''} · du plus assidu au moins assidu</p>
    ${l.map((x, i) => `<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--ligne)">
      <div class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</div>
      <div style="flex:1;min-width:0"><b>${esc(x.nom_complet || 'Sans nom')}</b>
        <div class="doux petit">${esc(x.telephone || '')}${d.noms !== 'titre' ? ` · ${x.nb_titres} titre${x.nb_titres > 1 ? 's' : ''}` : ''} · dernière écoute ${momentPrecis(x.derniere)}</div></div>
      <div class="compte-auditeurs"><b>${x.nb}</b><span>fois</span></div></div>`).join('') || '<p class="doux">Personne n\'a encore écouté.</p>'}
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
}

// Administrateur : qui a écouté un enseignement (ou tous ceux d'un artiste), et combien de fois
async function nomsLecteursEnseignement(o) {
  ouvrirModale('<p class="doux">Chargement…</p>');
  const { data, error } = await sb.rpc('lecteurs_enseignement', { p_id: o.id || null, p_artiste: o.artiste || null });
  if (error) { fermerModale(); return erreur(error); }
  const l = data || [];
  ouvrirModale(`<h2 style="margin-top:0">👂 Lecteurs de l'enseignement</h2>
    <p class="doux petit">${esc(o.titre)} · ${l.length} lecteur${l.length > 1 ? 's' : ''}</p>
    ${l.map((x, i) => `<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--ligne)">
      <div class="rang ${i < 3 ? 'podium' : ''}">${i + 1}</div>
      <div style="flex:1;min-width:0"><b>${esc(x.nom_complet || 'Sans nom')}</b>
        <div class="doux petit">${esc(x.telephone || '')}${o.artiste ? ` · ${x.nb_enseignements} enseignement${x.nb_enseignements > 1 ? 's' : ''}` : ''} · dernière écoute ${momentPrecis(x.derniere)}</div></div>
      <div class="compte-auditeurs"><b>${x.nb}</b><span>fois</span></div></div>`).join('') || '<p class="doux">Personne encore. Les noms sont enregistrés à partir d\'aujourd\'hui.</p>'}
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
}

// ---------- Zones d'écriture qui grandissent avec le texte ----------
function ajusterZone(z) { if (!z) return; z.style.height = 'auto'; z.style.height = Math.min(z.scrollHeight + 2, 200) + 'px'; }
document.addEventListener('input', (e) => { if (e.target.matches?.('textarea.zone-ecrire')) ajusterZone(e.target); });
// Vidée après l'envoi : on la remet à sa taille de départ
document.addEventListener('submit', (e) => { const z = e.target.querySelector?.('textarea.zone-ecrire'); if (z) setTimeout(() => { if (!z.value) z.style.height = ''; }, 600); }, true);
document.addEventListener('keydown', (e) => {
  const z = e.target;
  if (z.matches?.('textarea.zone-ecrire') && e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width: 900px)').matches) { e.preventDefault(); z.form?.requestSubmit(); }
});

// ---------- Lecteur des messages vocaux ----------
const tempsVocal = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function majVocal(b) {
  const a = $('audio', b); if (!a) return;
  const tot = isFinite(a.duration) && a.duration ? a.duration : Number(b.dataset.duree) || 0;
  const p = tot ? Math.min(1, a.currentTime / tot) : 0;
  $('.va-plein', b).style.width = (p * 100) + '%';
  $('.va-point', b).style.left = (p * 100) + '%';
  $('.va-temps', b).textContent = a.currentTime > 0 && !a.ended ? tempsVocal(a.currentTime) + ' / ' + tempsVocal(tot) : tempsVocal(tot);
  $('.va-jouer', b).textContent = a.paused ? '▶' : '❚❚';
  b.classList.toggle('en-cours', !a.paused);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-vocal]'); if (!b) return;
  if (!e.target.closest('.va-jouer, .va-barre')) return;   // ailleurs dans la bulle : menu du message (répondre…)
  e.stopPropagation();                                     // le bouton ▶ et la barre ne déclenchent pas le menu
  const a = $('audio', b);
  if (!a.dataset.branche) {
    a.dataset.branche = '1';
    ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach((ev) => a.addEventListener(ev, () => majVocal(b)));
    a.addEventListener('ended', () => { a.currentTime = 0; majVocal(b); });
  }
  const barre = e.target.closest('.va-barre');
  if (barre) {                                             // toucher la barre = aller à cet endroit
    const r = barre.getBoundingClientRect(), tot = isFinite(a.duration) && a.duration ? a.duration : Number(b.dataset.duree) || 0;
    if (tot) { try { a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * tot; } catch (_) {} }
    if (a.paused) a.play().catch(() => {});
    return;
  }
  if (!e.target.closest('.va-jouer')) return;
  if (a.paused) {
    if (lectureVocale.active) arreterLectureVocale();
    couperTousLesSons(a);                                  // chanson, clip, autres vocaux et musique de fond s'arrêtent
    a.play().catch(() => toast('Lecture impossible pour le moment.', true));
  } else a.pause();
}, true);

// =========================================================
// RÉACTIONS PAR EMOJI (appui long) : messages, partages du cœur, commentaires
// =========================================================
const EMOJIS_RAPIDES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const EMOJIS_PLUS = ['🔥', '👏', '🙌', '😍', '🥰', '😇', '💯', '✅', '🎉', '💪', '🤲', '✝️', '🕊️', '😊', '🤔', '😅', '🎵', '🌟', '😭', '🙂', '👌', '🤝', '💛', '😁'];
const TABLES_REACTION = { message: ['reactions_messages', 'message_id'], partage: ['reactions_partages', 'partage_id'], commentaire: ['reactions_commentaires', 'commentaire_id'] };
const reactionsCache = {};   // "type:id" → [{ emoji, profil_id, nom }]

async function lireReactions(type, ids) {
  const [table, col] = TABLES_REACTION[type];
  ids = [...new Set(ids)].filter(Boolean);
  ids.forEach((id) => { reactionsCache[type + ':' + id] = []; });
  if (!ids.length) return;
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await sb.from(table).select(`${col}, emoji, profil_id, cree_le, profils!profil_id(nom_complet)`).in(col, ids.slice(i, i + 150)).order('cree_le');
    (data || []).forEach((r) => reactionsCache[type + ':' + r[col]].push({ emoji: r.emoji, profil_id: r.profil_id, nom: r.profils?.nom_complet || 'Membre' }));
  }
}
function htmlReactions(type, id) {
  const l = reactionsCache[type + ':' + id] || [];
  if (!l.length) return '';
  const uid = etat.session?.user?.id, parEmoji = {};
  l.forEach((r) => { parEmoji[r.emoji] = (parEmoji[r.emoji] || 0) + 1; });
  const moi = l.some((r) => r.profil_id === uid);
  return `<button type="button" class="pastilles-reac ${moi ? 'moi' : ''}" data-voir-reac="${type}:${id}">${Object.entries(parEmoji).sort((a, b) => b[1] - a[1]).map(([e, n]) => `<span>${e}${n > 1 ? `<small>${n}</small>` : ''}</span>`).join('')}</button>`;
}
const zoneReac = (type, id) => `<div class="zone-reac" data-reac="${type}:${id}">${htmlReactions(type, id)}</div>`;
function majZoneReac(type, id) { $$(`[data-reac="${type}:${id}"]`).forEach((z) => { z.innerHTML = htmlReactions(type, id); }); }

async function reagir(type, id, emoji) {
  const [table, col] = TABLES_REACTION[type], uid = etat.session.user.id, cle = type + ':' + id;
  const l = reactionsCache[cle] || (reactionsCache[cle] = []);
  const mienne = l.find((r) => r.profil_id === uid);
  let error;
  if (mienne && mienne.emoji === emoji) {           // même emoji : on retire
    ({ error } = await sb.from(table).delete().eq(col, id).eq('profil_id', uid));
    if (!error) reactionsCache[cle] = l.filter((r) => r.profil_id !== uid);
  } else {
    ({ error } = await sb.from(table).upsert({ [col]: id, profil_id: uid, emoji }));
    if (!error) { reactionsCache[cle] = [...l.filter((r) => r.profil_id !== uid), { emoji, profil_id: uid, nom: etat.profil?.nom_complet || 'Vous' }]; }
  }
  if (error) return erreur(error);
  majZoneReac(type, id);
  if (navigator.vibrate) navigator.vibrate(12);
}

// Barre d'emojis (+ actions) au-dessus de l'élément touché longtemps
function fermerBarreReac() { $('#barre-reac')?.remove(); $('#voile-reac')?.remove(); $$('.reac-cible').forEach((x) => x.classList.remove('reac-cible')); }
function ouvrirBarreReac(el, type, id, actions = []) {
  fermerBarreReac();
  const uid = etat.session?.user?.id; if (!uid) return;
  const mienne = (reactionsCache[type + ':' + id] || []).find((r) => r.profil_id === uid)?.emoji;
  el.classList.add('reac-cible');
  document.body.insertAdjacentHTML('beforeend', `<div id="voile-reac"></div>
    <div id="barre-reac" role="dialog" aria-label="Réagir">
      <div class="reac-emojis">${EMOJIS_RAPIDES.map((e) => `<button type="button" data-emoji="${e}" class="${e === mienne ? 'choisi' : ''}">${e}</button>`).join('')}<button type="button" class="reac-plus" data-plus aria-label="Plus d'emojis">＋</button></div>
      <div class="reac-tous cache">${EMOJIS_PLUS.map((e) => `<button type="button" data-emoji="${e}" class="${e === mienne ? 'choisi' : ''}">${e}</button>`).join('')}</div>
      ${actions.length ? `<div class="reac-actions">${actions.map((a, i) => `<button type="button" data-action="${i}">${a.libelle}</button>`).join('')}</div>` : ''}
    </div>`);
  const barre = $('#barre-reac'), r = el.getBoundingClientRect();
  const h = barre.offsetHeight, w = barre.offsetWidth;
  let top = r.top - h - 8; if (top < 70) top = Math.min(r.bottom + 8, innerHeight - h - 10);
  barre.style.top = Math.max(10, top) + 'px';
  barre.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  $('#voile-reac').onclick = fermerBarreReac;
  barre.onclick = async (e) => {
    if (e.target.closest('[data-plus]')) { $('.reac-tous', barre).classList.toggle('cache'); return; }
    const em = e.target.closest('[data-emoji]');
    if (em) { fermerBarreReac(); return reagir(type, id, em.dataset.emoji); }
    const ac = e.target.closest('[data-action]');
    if (ac) { fermerBarreReac(); actions[Number(ac.dataset.action)].faire(); }
  };
}
const actionCopier = (texte) => ({ libelle: '📋 Copier', faire: async () => { try { await navigator.clipboard.writeText(texte); toast('Texte copié.'); } catch (_) { toast('Copie impossible sur cet appareil.', true); } } });

// Appui long (téléphone) ou clic droit (ordinateur) sur les éléments d'une zone
function activerAppuiLong(zone, selecteur, quand0) {
  if (!zone) return;
  zone.__appuiLong = quand0;                       // toujours la dernière version (liste rechargée)
  if (zone.dataset.appuiLong) return;
  zone.dataset.appuiLong = '1';
  const quand = (el) => zone.__appuiLong(el);
  let t = null, x0 = 0, y0 = 0, cible = null;
  const annuler = () => { clearTimeout(t); t = null; };
  zone.addEventListener('touchstart', (e) => {
    const el = e.target.closest(selecteur); if (!el || e.target.closest('button, a, textarea, input, audio, video, .va-barre')) return;
    cible = el; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    annuler(); t = setTimeout(() => { t = null; cible.dataset.appuiFait = '1'; setTimeout(() => delete cible?.dataset.appuiFait, 700); quand(cible); }, 480);
  }, { passive: true });
  zone.addEventListener('touchmove', (e) => { if (t && Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > 10) annuler(); }, { passive: true });
  zone.addEventListener('touchend', annuler); zone.addEventListener('touchcancel', annuler);
  zone.addEventListener('contextmenu', (e) => {
    const el = e.target.closest(selecteur); if (!el || e.target.closest('a, textarea, input, audio, video')) return;
    e.preventDefault();
    if (el.dataset.appuiFait) return;
    quand(el);
  });
  // Après un appui long, le « clic » qui suit ne doit pas ouvrir autre chose
  zone.addEventListener('click', (e) => { const el = e.target.closest(selecteur); if (el?.dataset.appuiFait) { e.stopPropagation(); e.preventDefault(); } }, true);
}

// Toucher les pastilles : qui a réagi
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-voir-reac]'); if (!b) return;
  e.stopPropagation();
  const [type, id] = b.dataset.voirReac.split(':'), uid = etat.session?.user?.id;
  const l = reactionsCache[type + ':' + id] || [];
  ouvrirModale(`<h2 style="margin-top:0">Réactions</h2>
    <div class="liste-reac">${l.map((r) => `<div class="ligne-reac"><span class="reac-emoji">${r.emoji}</span><span>${esc(r.profil_id === uid ? 'Vous' : r.nom)}</span>${r.profil_id === uid ? '<button class="lien-bouton petit" id="retirer-reac">Retirer</button>' : ''}</div>`).join('')}</div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  $('#retirer-reac')?.addEventListener('click', async () => { const mienne = l.find((r) => r.profil_id === uid); fermerModale(); if (mienne) await reagir(type, id, mienne.emoji); });
}, true);

// ---------- Partager le verset du jour : texte (WhatsApp, Facebook, autres, copier) ou belle image ----------
const messageVerset = (texte, ref) => `📖 Verset du jour\n\n« ${texte} »\n— ${ref}\n\nLu sur MongongoWay : ${URL_APPLI}`;
function grillePartageVerset(texte, ref) {
  const m = messageVerset(texte, ref);
  return `<div class="grille-partage">
    <a class="partage-btn whatsapp" href="https://wa.me/?text=${encodeURIComponent(m)}" target="_blank" rel="noopener"><span>💬</span>WhatsApp</a>
    <a class="partage-btn facebook" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(URL_APPLI)}&quote=${encodeURIComponent(m)}" target="_blank" rel="noopener"><span>📘</span>Facebook</a>
    <button class="partage-btn flamme" type="button" data-pv="flamme"><span>🔥</span>Flamme</button>
    <button class="partage-btn" type="button" data-pv="image"><span>🖼</span>En image</button>
    <button class="partage-btn" type="button" data-pv="autres"><span>📤</span>Autres…</button>
    <button class="partage-btn" type="button" data-pv="copier"><span>📋</span>Copier</button>
  </div><div class="pv-flamme cache"></div>`;
}
function brancherPartageVerset(zone, texte, ref) {
  const m = messageVerset(texte, ref);
  zone.querySelectorAll('[data-pv]').forEach((b) => b.onclick = async () => {
    const quoi = b.dataset.pv;
    if (quoi === 'copier') { try { await navigator.clipboard.writeText(m); toast('✓ Verset copié avec sa référence.'); } catch (_) { toast('Copie impossible sur cet appareil.', true); } return; }
    if (quoi === 'autres') {
      if (navigator.share) { try { await navigator.share({ title: 'Verset du jour · ' + ref, text: m }); } catch (_) {} }
      else { try { await navigator.clipboard.writeText(m); toast('Partage direct indisponible : verset copié, collez-le où vous voulez.'); } catch (_) {} }
      return;
    }
    if (quoi === 'flamme') { b.disabled = true; try { await preparerFlammeVerset(zone, texte, ref); } catch (e) { erreur(e); } finally { b.disabled = false; } return; }
    // En image : carte carrée prête pour WhatsApp, les statuts, Facebook…
    b.disabled = true;
    try {
      const blob = await imageVerset(texte, ref);
      const nom = `MongongoWay-verset-du-jour-${dateKin()}.jpg`;
      const fichier = new File([blob], nom, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [fichier] })) {
        try { await navigator.share({ files: [fichier], title: 'Verset du jour', text: `📖 ${ref} — MongongoWay ${URL_APPLI}` }); } catch (_) {}
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        toast('🖼 Image enregistrée dans Téléchargements : partagez-la où vous voulez.');
      }
    } catch (e) { erreur(e); } finally { b.disabled = false; }
  });
}
// 🔥 Verset en flamme : aperçu sous la grille, puis confirmation (tous les croyants la voient pendant 24 h)
async function preparerFlammeVerset(zone, texte, ref) {
  const z = zone.querySelector('.pv-flamme'); if (!z) return;
  const blob = await imageVerset(texte, ref, true), apercu = URL.createObjectURL(blob);
  z.innerHTML = `<img src="${apercu}" alt="Aperçu de la flamme">
    <div class="pv-flamme-texte"><b>Allumer ce verset en flamme ?</b><span class="doux petit">Tous les croyants le verront pendant 24 h.</span>
      <button class="btn petit" type="button" data-pvf="oui">🔥 Allumer</button><button class="btn petit secondaire" type="button" data-pvf="non">Annuler</button></div>`;
  z.classList.remove('cache'); z.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const fermer = () => { z.classList.add('cache'); z.innerHTML = ''; URL.revokeObjectURL(apercu); };
  z.querySelector('[data-pvf="non"]').onclick = fermer;
  z.querySelector('[data-pvf="oui"]').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Envoi…';
    const chemin = `${etat.session.user.id}/${Date.now()}.jpg`;
    let envoye = false;
    try {
      const { error: eu } = await sb.storage.from('flammes').upload(chemin, blob, { contentType: 'image/jpeg' });
      if (eu) throw new Error(/fetch|network/i.test(eu.message) ? 'La flamme n\'a pas pu être envoyée (connexion coupée). Réessayez.' : eu.message);
      envoye = true;
      const { error } = await sb.from('flammes').insert({ media_path: chemin, media_type: 'photo', legende: null });
      if (error) throw error;
      fermer(); toast('🔥 Le verset est allumé en flamme pour 24 h.');
      bandeFlammes($('#zone-flammes'));
    } catch (err) {
      if (envoye) sb.storage.from('flammes').remove([chemin]);
      erreur(err); b.disabled = false; b.textContent = '🔥 Allumer';
    }
  };
}
// Carte carrée (partage) ou verticale plein écran (flamme)
async function imageVerset(texte, ref, vertical = false) {
  const L = 1080, H = 1080, HT = vertical ? 1920 : H, c = document.createElement('canvas'); c.width = L; c.height = HT;
  const x = c.getContext('2d');
  const fond = x.createLinearGradient(0, 0, L, HT);
  fond.addColorStop(0, '#2a1f4a'); fond.addColorStop(0.55, '#1d1830'); fond.addColorStop(1, '#3a2a12');
  x.fillStyle = fond; x.fillRect(0, 0, L, HT);
  x.translate(0, (HT - H) / 2);   // le contenu reste centré en hauteur
  const halo = x.createRadialGradient(L * 0.78, H * 0.18, 10, L * 0.78, H * 0.18, 520);
  halo.addColorStop(0, 'rgba(232,184,64,.35)'); halo.addColorStop(1, 'rgba(232,184,64,0)');
  x.fillStyle = halo; x.fillRect(0, -(HT - H) / 2, L, HT);
  x.strokeStyle = 'rgba(232,184,64,.55)'; x.lineWidth = 3; x.strokeRect(46, 46, L - 92, H - 92);
  x.fillStyle = '#e8b840'; x.textAlign = 'center';
  x.font = '600 34px system-ui, sans-serif'; x.fillText('📖  VERSET DU JOUR', L / 2, 140);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '28px system-ui, sans-serif'; x.fillText(dateLongue(dateKin()), L / 2, 188);
  // Texte du verset : taille adaptée à sa longueur
  const mots = `« ${texte} »`.split(/\s+/);
  let taille = 58, lignes = [];
  for (; taille >= 30; taille -= 4) {
    x.font = `italic ${taille}px Georgia, 'Times New Roman', serif`;
    lignes = []; let l = '';
    for (const m of mots) { const t = l ? l + ' ' + m : m; if (x.measureText(t).width > L - 200 && l) { lignes.push(l); l = m; } else l = t; }
    if (l) lignes.push(l);
    if (lignes.length * taille * 1.35 <= 560) break;
  }
  const hauteur = lignes.length * taille * 1.35;
  let y = 250 + (560 - hauteur) / 2 + taille;
  x.fillStyle = '#ffffff'; x.font = `italic ${taille}px Georgia, 'Times New Roman', serif`;
  lignes.forEach((ln) => { x.fillText(ln, L / 2, y); y += taille * 1.35; });
  x.fillStyle = '#e8b840'; x.font = '700 44px system-ui, sans-serif'; x.fillText('— ' + ref, L / 2, Math.min(H - 190, y + 40));
  // Signature MongongoWay, centrée (« Mongongo » blanc + « Way » doré)
  x.textAlign = 'left';
  x.font = '700 40px system-ui, sans-serif'; const l1 = x.measureText('Mongongo').width;
  x.font = '400 40px system-ui, sans-serif'; const l2 = x.measureText('Way').width;
  const x0 = (L - l1 - l2) / 2;
  x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '700 40px system-ui, sans-serif'; x.fillText('Mongongo', x0, H - 100);
  x.fillStyle = '#e8b840'; x.font = '400 40px system-ui, sans-serif'; x.fillText('Way', x0 + l1, H - 100);
  x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '24px system-ui, sans-serif'; x.fillText('van86-hub.github.io/mongongo-way', L / 2, H - 62);
  return await new Promise((ok, ko) => c.toBlob((b) => b ? ok(b) : ko(new Error('Image impossible')), 'image/jpeg', 0.92));
}

// ---------- 🔖 Versets marqués ----------
const versetsMarques = { ids: new Set(), charge: false };
async function chargerVersetsMarques(forcer = false) {
  if (!etat.session || (versetsMarques.charge && !forcer)) return versetsMarques.ids;
  const { data } = await sb.from('versets_marques').select('livre, chapitre, verset');
  versetsMarques.ids = new Set((data || []).map((x) => `${x.livre}-${x.chapitre}-${x.verset}`)); versetsMarques.charge = true;
  return versetsMarques.ids;
}
function appliquerMarques(racine = document) {
  $$('.verset[data-v]', racine).forEach((v) => v.classList.toggle('marque', versetsMarques.ids.has(v.dataset.v)));
  $$('[data-marquer]', racine).forEach((b) => b.classList.toggle('actif', versetsMarques.ids.has(b.dataset.marquer)));
}
// Marquer / retirer la marque d'un verset (clé « livre-chapitre-verset »)
async function basculerMarque(cle, texte = null) {
  const [livre, chapitre, verset] = cle.split('-').map(Number);
  const ref = `${nomLivre(livre)} ${chapitre}:${verset}`;
  if (versetsMarques.ids.has(cle)) {
    const { error } = await sb.from('versets_marques').delete().eq('livre', livre).eq('chapitre', chapitre).eq('verset', verset);
    if (error) return erreur(error);
    versetsMarques.ids.delete(cle); toast(`Marque retirée : ${ref}`);
  } else {
    if (!texte) texte = document.querySelector(`.verset[data-v="${cle}"]`)?.textContent.replace(/^\s*\d+\s*/, '').trim() || '';
    const { error } = await sb.from('versets_marques').insert({ livre, chapitre, verset, texte: texte.slice(0, 2000), trad: bible.trad });
    if (error && error.code !== '23505') return erreur(error);
    versetsMarques.ids.add(cle); toast(`🔖 ${ref} marqué. Retrouvez-le dans Bible → Versets marqués.`);
  }
  appliquerMarques();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-marquer]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation(); basculerMarque(b.dataset.marquer);
}, true);
// Les versets affichés reçoivent leur marque dès qu'ils apparaissent
new MutationObserver(() => { if (vue.querySelector('.verset[data-v]')) chargerVersetsMarques().then(() => appliquerMarques(vue)); })
  .observe(vue, { childList: true });
async function vueVersetsMarques() {
  chargement();
  const { data, error } = await sb.from('versets_marques').select('*').order('cree_le', { ascending: false });
  if (error) throw error;
  const l = data || [];
  versetsMarques.ids = new Set(l.map((x) => `${x.livre}-${x.chapitre}-${x.verset}`)); versetsMarques.charge = true;
  const parLivre = [...new Set(l.map((x) => x.livre))].sort((a, b) => a - b);
  let ordre = 'date';
  const dessiner = () => {
    const liste = ordre === 'date' ? l : [...l].sort((a, b) => a.livre - b.livre || a.chapitre - b.chapitre || a.verset - b.verset);
    vue.innerHTML = `
      <a href="#/bible" class="retour">‹ Bible</a>
      <h1 style="margin-bottom:4px">🔖 Versets marqués</h1>
      <p class="doux petit" style="margin-top:0">${l.length} verset${l.length > 1 ? 's' : ''} · touchez 🔖 pendant l'écoute, ou touchez un verset puis « Marquer ».</p>
      ${l.length ? `<div class="boutons" style="margin:8px 0"><button class="btn petit ${ordre === 'date' ? '' : 'secondaire'}" data-ordre="date">Les plus récents</button><button class="btn petit ${ordre === 'bible' ? '' : 'secondaire'}" data-ordre="bible">Ordre de la Bible</button></div>
        ${ordre === 'bible' ? `<p class="doux petit">${parLivre.map((n) => esc(nomLivre(n))).join(' · ')}</p>` : ''}` : ''}
      ${liste.length ? liste.map((x) => `
        <div class="carte verset-marque">
          <p>« ${esc(x.texte)} »</p>
          <div class="vm-pied"><a href="#/bible/lire/${x.livre}/${x.chapitre}" data-aller-verset="${x.livre}-${x.chapitre}-${x.verset}"><b>${esc(nomLivre(x.livre))} ${x.chapitre}:${x.verset}</b></a>
            <span class="doux petit">${esc(NOM_TRAD[x.trad] || '')} · ${momentPrecis(x.cree_le)}</span>
            <span class="vm-actions"><button class="lien-bouton" data-partager-vm="${x.livre}-${x.chapitre}-${x.verset}" title="Partager">📤</button><button class="lien-bouton" data-retirer-vm="${x.livre}-${x.chapitre}-${x.verset}" title="Retirer la marque">✕</button></span></div>
        </div>`).join('') : '<div class="vide">Aucun verset marqué pour le moment.<br>Pendant la lecture à voix haute, touchez 🔖 à côté de la référence ; ou touchez un verset puis « 🔖 Marquer ce verset ».</div>'}`;
    $$('[data-ordre]').forEach((b) => b.onclick = () => { ordre = b.dataset.ordre; dessiner(); });
    $$('[data-retirer-vm]').forEach((b) => b.onclick = async () => {
      const k = b.dataset.retirerVm; await basculerMarque(k);
      const i = l.findIndex((x) => `${x.livre}-${x.chapitre}-${x.verset}` === k); if (i >= 0) l.splice(i, 1); dessiner();
    });
    $$('[data-partager-vm]').forEach((b) => b.onclick = async () => {
      const x = l.find((y) => `${y.livre}-${y.chapitre}-${y.verset}` === b.dataset.partagerVm);
      const ref = `${nomLivre(x.livre)} ${x.chapitre}:${x.verset}`, msg = `« ${x.texte} »\n— ${ref}\n\n📖 Lu sur MongongoWay : ${URL_APPLI}#/bible/lire/${x.livre}/${x.chapitre}`;
      if (navigator.share) { try { await navigator.share({ title: ref, text: msg }); } catch (_) {} }
      else { try { await navigator.clipboard.writeText(msg); toast('✓ Verset copié.'); } catch (_) {} }
    });
    $$('[data-aller-verset]').forEach((a) => a.onclick = () => { try { sessionStorage.setItem('mw-verset-cible', a.dataset.allerVerset); } catch (_) {} });
  };
  dessiner();
}
// En arrivant sur un chapitre depuis « Versets marqués » : on centre le verset
new MutationObserver(() => {
  let k = null; try { k = sessionStorage.getItem('mw-verset-cible'); } catch (_) {}
  const el = k && vue.querySelector(`.verset[data-v="${k}"]`);
  if (!el) return;
  try { sessionStorage.removeItem('mw-verset-cible'); } catch (_) {}
  setTimeout(() => { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('verset-choisi'); setTimeout(() => el.classList.remove('verset-choisi'), 2500); }, 300);
}).observe(vue, { childList: true });

// ---------- Toucher un verset : écouter à partir de lui, le partager ou le copier ----------
const NOM_TRAD = { ls1910: 'Louis Segond', kjv: 'King James' };
const URL_APPLI = 'https://van86-hub.github.io/mongongo-way/';
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('.texte-bible .verset, #vue .passage-jour .verset');
  if (!el || !el.dataset.v || e.target.closest('a, button')) return;
  const [livre, chap, verset] = el.dataset.v.split('-').map(Number);
  const texte = el.textContent.replace(/^\s*\d+\s*/, '').trim();
  const ref = `${nomLivre(livre)} ${chap}:${verset}`;
  const lien = `${URL_APPLI}#/bible/lire/${livre}/${chap}`;
  const message = `« ${texte} »\n— ${ref} (${NOM_TRAD[bible.trad] || 'Bible'})\n\n📖 Lu sur MongongoWay : ${lien}`;
  el.classList.add('verset-choisi');
  ouvrirModale(`
    <div class="verset-partage"><p>« ${esc(texte)} »</p><b>${esc(ref)}</b> <span class="doux petit">· ${esc(NOM_TRAD[bible.trad] || '')}</span></div>
    <button class="btn plein" id="v-ecouter">🔊 Écouter à partir de ce verset</button>
    <button class="btn secondaire plein" style="margin-top:8px" id="v-marquer">${versetsMarques.ids.has(el.dataset.v) ? '✕ Retirer la marque 🔖' : '🔖 Marquer ce verset'}</button>
    <div class="titre-partage">Partager ce verset</div>
    <div class="grille-partage">
      <a class="partage-btn whatsapp" href="https://wa.me/?text=${encodeURIComponent(message)}" target="_blank" rel="noopener"><span>💬</span>WhatsApp</a>
      <a class="partage-btn facebook" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(lien)}&quote=${encodeURIComponent(message)}" target="_blank" rel="noopener"><span>📘</span>Facebook</a>
      <button class="partage-btn" id="v-autres"><span>📤</span>Autres…</button>
      <button class="partage-btn" id="v-copier"><span>📋</span>Copier</button>
    </div>
    <button class="btn secondaire plein" style="margin-top:12px" data-fermer>Fermer</button>`);
  const fin = () => el.classList.remove('verset-choisi');
  new MutationObserver((_, o) => { if ($('#modale').classList.contains('cache')) { fin(); o.disconnect(); } }).observe($('#modale'), { attributes: true, attributeFilter: ['class'] });
  $('#v-ecouter').onclick = () => {
    fermerModale();
    const i = [...vue.querySelectorAll('.verset')].indexOf(el);
    if (lectureVocale.active) arreterLectureVocale();
    ecouterVersets(false, Math.max(0, i));
  };
  $('#v-marquer').onclick = async () => { fermerModale(); await basculerMarque(el.dataset.v, texte); };
  $('#v-copier').onclick = async () => { try { await navigator.clipboard.writeText(message); toast('✓ Verset copié avec sa référence.'); } catch (_) { toast('Copie impossible sur cet appareil.', true); } };
  $('#v-autres').onclick = async () => {
    if (navigator.share) { try { await navigator.share({ title: ref, text: message }); } catch (_) {} }
    else { try { await navigator.clipboard.writeText(message); toast('Partage direct indisponible : verset copié, collez-le où vous voulez.'); } catch (_) {} }
  };
});


// =========================================================
// PROGRAMMES DE LECTURE PERSONNELS
// =========================================================
const refJourPlan = (j) => `${nomLivre(j.debut_livre)} ${j.debut_chap}${j.fin_livre !== j.debut_livre ? ` → ${nomLivre(j.fin_livre)} ${j.fin_chap}` : j.fin_chap !== j.debut_chap ? `-${j.fin_chap}` : ''}`;
const jourDuPlan = (p, d = dateKin()) => Math.round((new Date(d + 'T12:00:00Z') - new Date(p.date_debut + 'T12:00:00Z')) / 864e5) + 1;
const heuresTexte = (h) => (h?.length ? h.slice().sort((a, b) => a - b).map((x) => `${x} h`).join(', ') : 'aucun rappel');
async function dessinerMesPlans() {
  const zone = $('#mes-plans'); if (!zone || !etat.session) return;
  const { data: plans } = await sb.from('plans_lecture').select('*, plans_lecture_jours(jour, lu_le, debut_livre, debut_chap, fin_livre, fin_chap, nb_versets)').eq('actif', true).order('cree_le');
  zone.innerHTML = `<div class="titre-section"><h2>📅 Mes programmes personnels</h2><button class="btn petit" id="nouveau-plan">＋ Créer</button></div>
    ${(plans || []).map((p) => {
      const jours = p.plans_lecture_jours || [], lus = jours.filter((j) => j.lu_le).length, k = jourDuPlan(p);
      const auj = jours.find((j) => j.jour === k), retard = jours.filter((j) => j.jour < k && !j.lu_le).length;
      const etatTxt = k < 1 ? `commence le ${esc(dateLongue(p.date_debut))}` : k > p.nb_jours ? (lus >= p.nb_jours ? '🎉 Terminé !' : `terminé · ${p.nb_jours - lus} jour(s) à rattraper`) : auj ? `Aujourd'hui (jour ${k}/${p.nb_jours}) : <b>${esc(refJourPlan(auj))}</b> ${auj.lu_le ? '✓' : ''}` : '';
      return `<a class="carte plan-perso" href="#/bible/plan/${p.id}">
        <div class="plan-tete"><b>${esc(p.titre)}</b><span class="doux petit">${Math.round(100 * lus / p.nb_jours)} %</span></div>
        <div class="jauge"><span style="width:${Math.round(100 * lus / p.nb_jours)}%"></span></div>
        <div class="petit" style="margin-top:6px">${etatTxt}${retard && k <= p.nb_jours ? ` · <span style="color:var(--rouge)">${retard} en retard</span>` : ''}</div>
        <div class="doux petit">🔔 ${heuresTexte(p.heures_rappel)}</div></a>`;
    }).join('') || '<p class="doux petit">Choisissez un livre (ou plusieurs), une durée et vos heures de rappel : l\'application découpe la lecture jour par jour et vous rappelle à l\'heure choisie.</p>'}`;
  $('#nouveau-plan').onclick = () => formulairePlan();
}
function formulairePlan(plan = null) {
  const livres = bible.livres || [];
  const optLivres = (sel) => livres.map((l) => `<option value="${l.num}" ${l.num === sel ? 'selected' : ''}>${esc(l.nom_fr)} (${l.nb_chapitres} ch.)</option>`).join('');
  const heures = new Set(plan?.heures_rappel || [12]);
  ouvrirModale(`
    <h2 style="margin-top:0">${plan ? '✏ Modifier mon programme' : '📅 Mon programme de lecture'}</h2>
    ${plan ? '' : `
    <label>Je lis à partir du livre</label><select id="pl-debut">${optLivres(19)}</select>
    <label>jusqu'à la fin du livre</label><select id="pl-fin">${optLivres(19)}</select>
    <div class="deux-colonnes">
      <div><label>À partir du</label><input type="date" id="pl-date" value="${dateKin()}"></div>
      <div><label>Pendant</label><select id="pl-duree">${[[7, '1 semaine'], [14, '2 semaines'], [30, '1 mois'], [60, '2 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an']].map(([n, t]) => `<option value="${n}" ${n === 30 ? 'selected' : ''}>${t}</option>`).join('')}<option value="autre">Autre…</option></select></div>
    </div>
    <div id="pl-autre-zone" class="cache"><label>Nombre de jours</label><input type="number" id="pl-jours" min="1" max="730" value="30"></div>
    <p class="doux petit" id="pl-apercu"></p>`}
    <label>Titre</label><input id="pl-titre" maxlength="120" value="${esc(plan?.titre || '')}" placeholder="Ex. : Psaumes en 1 mois">
    <label>🔔 Me rappeler chaque jour à (jusqu'à 4 heures)</label>
    <div class="heures-rappel">${Array.from({ length: 19 }, (_, i) => i + 5).map((h) => `<button type="button" data-h="${h}" class="${heures.has(h) ? 'actif' : ''}">${h} h</button>`).join('')}</div>
    <button class="btn plein" id="pl-ok" style="margin-top:14px">${plan ? 'Enregistrer' : 'Créer mon programme'}</button>
    ${plan ? '<button class="lien-bouton petit" style="color:var(--rouge);margin-top:10px" id="pl-suppr">🗑 Supprimer ce programme</button>' : ''}
    <button class="btn secondaire plein" style="margin-top:10px" data-fermer>Annuler</button>`);
  $$('.heures-rappel [data-h]').forEach((b) => b.onclick = () => {
    const h = +b.dataset.h;
    if (heures.has(h)) heures.delete(h); else { if (heures.size >= 4) return toast('4 heures de rappel au maximum.', true); heures.add(h); }
    b.classList.toggle('actif', heures.has(h));
  });
  const nbJours = () => ($('#pl-duree').value === 'autre' ? +$('#pl-jours').value || 1 : +$('#pl-duree').value);
  const apercu = () => {
    if (plan) return;
    let d = +$('#pl-debut').value, f = +$('#pl-fin').value;
    if (f < d) { $('#pl-fin').value = d; f = d; }
    const ch = livres.filter((l) => l.num >= d && l.num <= f).reduce((t, l) => t + l.nb_chapitres, 0), n = Math.min(nbJours(), ch);
    $('#pl-apercu').innerHTML = `📖 ${ch} chapitres en ${n} jours · environ <b>${(ch / n).toFixed(1).replace('.0', '').replace('.', ',')} chapitre${ch / n > 1 ? 's' : ''} par jour</b> (découpés pour que chaque jour ait à peu près la même longueur).`;
    if (!$('#pl-titre').dataset.touche) $('#pl-titre').value = `${nomLivre(d)}${f !== d ? ' → ' + nomLivre(f) : ''} en ${$('#pl-duree').selectedOptions[0].text === 'Autre…' ? n + ' jours' : $('#pl-duree').selectedOptions[0].text}`;
  };
  if (!plan) {
    ['#pl-debut', '#pl-fin', '#pl-jours'].forEach((x) => $(x).oninput = apercu);
    $('#pl-duree').onchange = () => { $('#pl-autre-zone').classList.toggle('cache', $('#pl-duree').value !== 'autre'); apercu(); };
    $('#pl-titre').oninput = () => { $('#pl-titre').dataset.touche = '1'; };
    apercu();
  }
  $('#pl-ok').onclick = async () => {
    const titre = $('#pl-titre').value.trim(); if (!titre) return toast('Donnez un titre à votre programme.', true);
    const b = $('#pl-ok'); b.disabled = true;
    const h = [...heures].sort((x, y) => x - y);
    const { data, error } = plan
      ? await sb.from('plans_lecture').update({ titre, heures_rappel: h }).eq('id', plan.id)
      : await sb.rpc('creer_plan_lecture', { p_titre: titre, p_livre_debut: +$('#pl-debut').value, p_livre_fin: +$('#pl-fin').value, p_date_debut: $('#pl-date').value || dateKin(), p_nb_jours: nbJours(), p_heures: h });
    b.disabled = false;
    if (error) return erreur(error);
    fermerModale();
    toast(plan ? '✓ Programme modifié.' : `✓ Programme créé ! ${h.length ? 'Rappel chaque jour à ' + heuresTexte(h) + '.' : ''}`);
    location.hash = '#/bible/plan/' + (plan ? plan.id : data);
    if (plan) vueBiblePlan(plan.id);
  };
  $('#pl-suppr')?.addEventListener('click', async () => {
    if (!confirm(`Supprimer définitivement le programme « ${plan.titre} » et sa progression ?`)) return;
    const { error } = await sb.from('plans_lecture').delete().eq('id', plan.id);
    if (error) return erreur(error);
    fermerModale(); toast('Programme supprimé.'); location.hash = '#/bible';
  });
}
async function vueBiblePlan(id) {
  const { data: p, error } = await sb.from('plans_lecture').select('*, plans_lecture_jours(*)').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!p) { vue.innerHTML = '<a href="#/bible" class="retour">‹ Bible</a><div class="vide">Programme introuvable.</div>'; return; }
  const jours = (p.plans_lecture_jours || []).sort((a, b) => a.jour - b.jour), k = jourDuPlan(p), lus = jours.filter((j) => j.lu_le).length;
  const dateDuJour = (n) => dateKin(new Date(new Date(p.date_debut + 'T12:00:00Z').getTime() + (n - 1) * 864e5));
  vue.innerHTML = `<a href="#/bible" class="retour">‹ Bible</a>
    <h1>📅 ${esc(p.titre)}</h1>
    <p class="doux petit">${esc(nomLivre(p.livre_debut))}${p.livre_fin !== p.livre_debut ? ' → ' + esc(nomLivre(p.livre_fin)) : ''} · ${p.nb_jours} jours à partir du ${esc(dateLongue(p.date_debut))} · 🔔 ${heuresTexte(p.heures_rappel)}</p>
    <div class="carte"><div class="plan-tete"><b>${lus}/${p.nb_jours} jours lus</b><span>${Math.round(100 * lus / p.nb_jours)} %</span></div><div class="jauge"><span style="width:${Math.round(100 * lus / p.nb_jours)}%"></span></div>
      <div class="boutons" style="margin-top:10px"><button class="btn secondaire petit" id="pl-modif">✏ Titre et rappels</button></div></div>
    <div class="liste-programme">${jours.map((j) => {
      const d = dateDuJour(j.jour), cls = j.lu_le ? 'lu' : j.jour === k ? 'auj' : j.jour < k ? 'manque' : '';
      return `<a class="ligne-prog ${cls}" href="#/bible/plan/${p.id}/${j.jour}"><span class="lp-j">${j.jour}</span><span class="lp-r">${esc(refJourPlan(j))}<br><span class="doux petit">${esc(dateLongue(d))} · ${j.nb_versets} versets</span></span><span class="lp-e">${j.lu_le ? '✓' : cls === 'auj' ? '●' : ''}</span></a>`;
    }).join('')}</div>`;
  $('#pl-modif').onclick = () => formulairePlan(p);
  vue.querySelector('.ligne-prog.auj')?.scrollIntoView({ block: 'center' });
}
async function vueBiblePlanJour(id, n) {
  const [{ data: p }, { data: j }] = await Promise.all([
    sb.from('plans_lecture').select('*').eq('id', id).maybeSingle(),
    sb.from('plans_lecture_jours').select('*').eq('plan_id', id).eq('jour', n).maybeSingle()]);
  if (!p || !j) { vue.innerHTML = '<a href="#/bible" class="retour">‹ Bible</a><div class="vide">Lecture introuvable.</div>'; return; }
  const vs = await versetsPassage({ debut_livre: j.debut_livre, debut_chap: j.debut_chap, debut_vers: 1, fin_livre: j.fin_livre, fin_chap: j.fin_chap, fin_vers: 999 });
  vue.innerHTML = `<a href="#/bible/plan/${p.id}" class="retour">‹ ${esc(p.titre)}</a>
    <div class="tete-bible"><h1>${esc(refJourPlan(j))}</h1>${choixTraduction()}</div>
    <p class="doux petit">Jour ${n}/${p.nb_jours} · ${j.nb_versets} versets · environ ${Math.max(3, Math.round(j.nb_versets / 7))} min</p>
    ${bandeauMarque()}
    <div class="barre-ecoute"><button class="btn secondaire petit" id="btn-ecouter-bible">🔊 Écouter</button><button class="btn secondaire petit cache" id="btn-pause-bible">⏸ Pause</button><button class="btn secondaire petit" id="btn-voix-bible">👩 Voix de femme</button><button class="lien-bouton petit cache" id="btn-debut-bible">↺ Depuis le début</button><select id="bible-musique" title="Musique sous la lecture"><option value="quietseas">🎵 Quiet Seas</option><option value="aucune">🔇 Sans musique</option><option value="radio">🎵 Radio chrétienne</option><option value="mongongo">🎵 Titres MongongoWay</option></select><span class="doux petit nb-versets"></span></div>
    <article class="texte-bible">${htmlVersets(vs, true)}</article>
    <div class="carte" style="text-align:center;margin-top:16px">${j.lu_le ? `<p>✓ Lu le ${esc(new Date(j.lu_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</p><button class="lien-bouton petit" id="pl-pas-lu">Marquer comme non lu</button>` : '<button class="btn plein" id="pl-lu">✓ J\'ai lu cette portion</button>'}</div>
    <div class="nav-chapitres">${n > 1 ? `<a class="btn secondaire" href="#/bible/plan/${p.id}/${n - 1}">‹ Jour ${n - 1}</a>` : '<span></span>'}${n < p.nb_jours ? `<a class="btn secondaire" href="#/bible/plan/${p.id}/${n + 1}">Jour ${n + 1} ›</a>` : ''}</div>`;
  brancherTraduction(() => vueBiblePlanJour(id, n));
  demarrerEcoutePage(); brancherMarque(); brancherChoixMusique();
  const marquer = async (oui) => {
    const { error } = await sb.from('plans_lecture_jours').update({ lu_le: oui ? new Date().toISOString() : null }).eq('plan_id', id).eq('jour', n);
    if (error) return erreur(error);
    if (oui) {
      const { count } = await sb.from('plans_lecture_jours').select('jour', { count: 'exact', head: true }).eq('plan_id', id).is('lu_le', null);
      toast(count === 0 ? '🎉 Bravo ! Programme terminé, gloire à Dieu !' : '✓ Bravo ! Lecture du jour faite.');
    }
    vueBiblePlanJour(id, n);
  };
  $('#pl-lu')?.addEventListener('click', () => marquer(true));
  $('#pl-pas-lu')?.addEventListener('click', () => marquer(false));
}
