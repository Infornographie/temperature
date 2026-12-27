// Lever / coucher du soleil (approximation NOAA, précise à 1 ou 2 minutes).

function sunTimes(date, latitude, longitude){
  const rad = Math.PI / 180;
  const dayOfYear = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000);
  const y = 2 * Math.PI / 365 * (dayOfYear - 1);
  const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(y) - 0.032077 * Math.sin(y)
    - 0.014615 * Math.cos(2 * y) - 0.040849 * Math.sin(2 * y));
  const declination = 0.006918 - 0.399912 * Math.cos(y) + 0.070257 * Math.sin(y)
    - 0.006758 * Math.cos(2 * y) + 0.000907 * Math.sin(2 * y)
    - 0.002697 * Math.cos(3 * y) + 0.00148 * Math.sin(3 * y);
  const lat = latitude * rad;
  const cosHour = Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(declination)) - Math.tan(lat) * Math.tan(declination);
  const halfDay = Math.acos(Math.min(1, Math.max(-1, cosHour))) / rad * 4;   // minutes
  const noon = 720 - 4 * longitude - equationOfTime;                         // minutes UTC
  const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return { sunrise: midnight + (noon - halfDay) * 60000, sunset: midnight + (noon + halfDay) * 60000 };
}

// Renvoie une fonction date -> fait-il jour ? (un seul calcul par journée)
export function daylightAt(latitude, longitude){
  const cache = new Map();
  return date => {
    const key = date.toDateString();
    if (!cache.has(key)) cache.set(key, sunTimes(date, latitude, longitude));
    const { sunrise, sunset } = cache.get(key);
    return date >= sunrise && date < sunset;
  };
}
