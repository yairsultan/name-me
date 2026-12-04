// Family invite: separate link and code from the room. Guests join with
// ?family=<code> and never learn the room code.

export function familyUrl(code) {
  return `${window.location.origin}${window.location.pathname}?family=${code}`
}

export function familyInviteText(code, parentNames) {
  const who = parentNames && parentNames.length ? parentNames.join(' ו') : 'ההורים'
  return `${who} מזמינים אתכם לעזור לבחור שם לתינוק 🥂\nב-NameMe מחליקים על שמות ומציעים את האהובים עליכם. לא רואים מה ההורים בחרו, רק ממליצים.\nנכנסים כאן: ${familyUrl(code)}`
}

export function familyWhatsappUrl(code, parentNames) {
  return `https://wa.me/?text=${encodeURIComponent(familyInviteText(code, parentNames))}`
}
