export function roomImageUrl(image) {
  if (!image) return ''
  if (/^(https?:)?\/\//i.test(image) || image.startsWith('/')) return image
  const directory = /^upload_[a-f0-9]{32}\.(jpg|png|webp)$/.test(image) ? '/api/v1/room-images/' : '/frontend/uploads/rooms/'
  return directory + encodeURIComponent(image)
}
