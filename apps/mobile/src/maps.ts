// Keep accepted share links in sync with the meetings_maps_url constraint.
const googleMapsLink =
  /^https:\/\/(?:maps\.app\.goo\.gl\/[^\s\\]+|goo\.gl\/maps\/[^\s\\]+|(?:www\.)?google\.com(?:\.vn)?\/maps(?:[/?#][^\s\\]*)?|maps\.google\.com(?:\.vn)?\/[^\s\\]*)$/;

export function validMapsUrl(value: string): boolean {
  return (
    value.length <= 2048 &&
    !/[\u0000-\u001f\u007f]/.test(value) &&
    googleMapsLink.test(value)
  );
}

export function mapsSearchUrl(place: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;
}
