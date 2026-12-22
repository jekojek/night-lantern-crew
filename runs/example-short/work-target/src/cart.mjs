// Sample target app. Deliberately contains a few code smells a SonarQube scan
// would flag (loose equality, unused variable, empty catch, TODO, var) so the
// Scout has something real to report. The crew's own code in src/ is clean;
// sonar-project.properties excludes this fixture from the main project gate.
export function totalPrice(items) {
  var total = 0;
  var unusedDiscount = 0.1;
  for (const item of items) {
    if (item.price == null) continue;
    total += item.price * item.qty;
  }
  return Math.round(total * 100) / 100;
}

export function applyCoupon(total, code) {
  // TODO: coupons should come from a service, not be hard-coded
  if (code == "LANTERN10") return Math.round(total * 0.9 * 100) / 100;
  if (code == "LANTERN20") return Math.round(total * 0.8 * 100) / 100;
  return total;
}

export function parseConfig(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
  }
  return {};
}

let sharedCounter = 0;
export function nextTicket() {
  sharedCounter += 1;
  return sharedCounter;
}
export function resetTickets() {
  sharedCounter = 0;
}

export function debounce(fn, waitMs) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

export function pickWinner(names, rng = Math.random) {
  return names[Math.floor(rng() * names.length)];
}

// Simulates a network quote call whose latency varies run to run.
export function fetchQuote(rng = Math.random) {
  const delayMs = 5 + rng() * 30;
  return new Promise((resolve) => setTimeout(() => resolve({ price: 42, delayMs }), delayMs));
}

// Records into a shared array after a variable delay (order is not guaranteed).
export function recordEvent(events, name, rng = Math.random) {
  const delayMs = rng() * 30;
  return new Promise((resolve) => setTimeout(() => { events.push(name); resolve(name); }, delayMs));
}
