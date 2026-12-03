/* قبلة: اتجاه القبلة من الإسكندرية بحساب رياضي (الكعبة 21.4225, 39.8262) */
import { make, say } from '../../lib/funlib.js';
const KA = { lat: 21.4225, lon: 39.8262 };
const ALX = { lat: 31.2001, lon: 29.9187 };
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const bearing = (a, b) => {
  const dLon = rad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
};
const compass = (b) => {
  const names = ['شمال ⬆️', 'شمال شرق ↗️', 'شرق ➡️', 'جنوب شرق ↘️', 'جنوب ⬇️', 'جنوب غرب ↙️', 'غرب ⬅️', 'شمال غرب ↖️'];
  return names[Math.round(b / 45) % 8];
};
export default make('qibla', 10000, async (m, { conn }) => {
  const b = bearing(ALX, KA);
  await say(conn, m, `🧭 *اتجاه القبلة من الإسكندرية*\n\n*${b.toFixed(1)}°* من الشمال (${compass(b)})\n\n_يعني لو الشمال قدامك، لف ${b.toFixed(0)} درجة مع عقارب الساعة._\n_الحساب رياضي على إحداثيات الكعبة (21.4225, 39.8262) — لو في مدينة تانية قولي._`);
}, ['قبلة', 'قبله']);
