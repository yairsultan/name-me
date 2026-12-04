// Partner invite: one canonical text + links, used by both the created-room
// screen and the in-room waiting banner, so every share path says the same
// thing and carries the direct join link.

export function joinUrl(code) {
  return `${window.location.origin}${window.location.pathname}?code=${code}`
}

export function inviteText(code) {
  return `NameMe, טינדר לשמות לתינוק 🙂\nמחליקים ימינה על שמות שאוהבים, וכששנינו אוהבים את אותו שם - יש התאמה!\nמצטרפים אליי כאן: ${joinUrl(code)}`
}

export function whatsappShareUrl(code) {
  return `https://wa.me/?text=${encodeURIComponent(inviteText(code))}`
}
