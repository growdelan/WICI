'use strict';
// A replay clock is bounded by observed positions. Long gaps have no interpolated aircraft.
(function (root) {
  const MAX_POSITION_GAP = 120, MAX_RADAR_AGE = 15 * 60;
  function atOrBefore(items, time) {
    let low = 0, high = items.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (items[mid].time <= time) low = mid + 1;
      else high = mid;
    }
    return low - 1;
  }
  const radians = degrees => degrees * Math.PI / 180;
  const turn = (from, to) => ((to - from + 540) % 360) - 180;
  const compass = degrees => (degrees % 360 + 360) % 360;
  function course(a, b) {
    if (!a || !b || (a.lon === b.lon && a.lat === b.lat)) return null;
    const dy = radians(b.lon - a.lon), p = radians(a.lat), q = radians(b.lat);
    return compass(Math.atan2(Math.sin(dy) * Math.cos(q),
      Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(dy)) * 180 / Math.PI);
  }
  function sample(points, time) {
    const index = atOrBefore(points, time), a = points[index], b = points[index + 1];
    if (!a || (!b && time !== a.time)) return null;
    const connected = b && b.time - a.time <= MAX_POSITION_GAP;
    if (a.time !== time && !connected) return null;
    const previous = points[index - 1];
    const derived = connected ? course(a, b) : previous && a.time - previous.time <= MAX_POSITION_GAP ? course(previous, a) : null;
    const heading = Number.isFinite(a.heading) ? a.heading : derived;
    if (time === a.time) return {...a, heading, index, measured: true};
    const weight = (time - a.time) / (b.time - a.time);
    const next = points[index+2];
    const target = Number.isFinite(b.heading) ? b.heading :
      (next && next.time-b.time<=MAX_POSITION_GAP ? course(b,next) : derived);
    return {index, time, lat: a.lat + (b.lat - a.lat) * weight,
      lon: compass(a.lon + turn(a.lon, b.lon) * weight + 180) - 180,
      alt_m: a.alt_m + (b.alt_m - a.alt_m) * weight,
      heading: Number.isFinite(heading) && Number.isFinite(target) ? compass(heading + turn(heading, target) * weight) : heading,
      measured: false};
  }
  // Read only samples in the same leg, including at the first/last observation.
  // A time-symmetric window makes the pose deterministic when scrubbing backwards.
  function motion(points, point) {
    if (!point) return null;
    let first = point.index, last = first;
    while (first > 0 && points[first].time > point.time-3 &&
           points[first].time-points[first-1].time <= MAX_POSITION_GAP) first--;
    while (last+1 < points.length && points[last].time < point.time+3 &&
           points[last+1].time-points[last].time <= MAX_POSITION_GAP) last++;
    if (first === last) return null;
    const start = sample(points,Math.max(points[first].time,point.time-3));
    const end = sample(points,Math.min(points[last].time,point.time+3));
    const dt = end.time-start.time;
    const h = Math.sin(radians(end.lat-start.lat)/2)**2 +
      Math.cos(radians(start.lat))*Math.cos(radians(end.lat))*Math.sin(radians(end.lon-start.lon)/2)**2;
    const speed = 12742017.6*Math.asin(Math.sqrt(Math.min(1,h))) / dt;
    const climb = (end.alt_m-start.alt_m)/dt;
    const turnRate = Number.isFinite(start.heading) && Number.isFinite(end.heading)
      ? radians(turn(start.heading,end.heading)) / dt : 0;
    const limit = (angle, cap) => Math.min(radians(cap),Math.max(-radians(cap),angle));
    // Coordinated-turn approximation for the model only. These are not attitude measurements.
    const bank = speed > 15 ? limit(Math.atan(speed * turnRate / 9.80665),28) : 0;
    const pitch = speed > 15 ? limit(Math.atan2(climb,speed),14) : 0;
    return {speed,climb,bank,pitch};
  }
  function radarAt(frames, time) {
    const frame = frames[atOrBefore(frames, time)];
    return {frame, usable: Boolean(frame && time - frame.time <= MAX_RADAR_AGE)};
  }
  function legs(points) {
    const result = [];
    for (const point of points) {
      const leg = result.at(-1);
      if (!leg || point.time - leg.at(-1).time > MAX_POSITION_GAP) result.push([point]);
      else leg.push(point);
    }
    return result;
  }
  const api = {MAX_POSITION_GAP, sample, motion, radarAt, legs};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WiciFlightReplayData = api;
})(typeof window !== 'undefined' ? window : globalThis);
