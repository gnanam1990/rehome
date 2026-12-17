const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ALLOWED_KEYS = new Set(['start', 'end', 'backupStart', 'backupEnd', 'collected', 'missed']);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function assertTime(value, name) {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) {
    throw new TypeError(`${name} must be a same-day HH:MM time`);
  }
}

export function validatePickup(pickup) {
  if (pickup === null || typeof pickup !== 'object' || Array.isArray(pickup)) {
    throw new TypeError('pickup must be an object');
  }

  for (const key of Reflect.ownKeys(pickup)) {
    if (typeof key !== 'string' || !ALLOWED_KEYS.has(key)) {
      throw new TypeError(`pickup has an unsupported key: ${String(key)}`);
    }
  }

  for (const key of ['start', 'end', 'collected']) {
    if (!hasOwn(pickup, key)) {
      throw new TypeError(`pickup.${key} is required`);
    }
  }

  assertTime(pickup.start, 'pickup.start');
  assertTime(pickup.end, 'pickup.end');

  if (typeof pickup.collected !== 'boolean') {
    throw new TypeError('pickup.collected must be a boolean');
  }

  if (pickup.end <= pickup.start) {
    throw new TypeError('pickup.end must be after pickup.start');
  }

  const hasBackupStart = hasOwn(pickup, 'backupStart');
  const hasBackupEnd = hasOwn(pickup, 'backupEnd');

  if (hasOwn(pickup, 'missed') && (pickup.missed !== true || pickup.collected || hasBackupStart)) {
    throw new TypeError('A missed pickup must be uncollected with no remaining backup');
  }

  if (hasBackupStart !== hasBackupEnd) {
    throw new TypeError('pickup.backupStart and pickup.backupEnd must be provided together');
  }

  if (hasBackupStart) {
    assertTime(pickup.backupStart, 'pickup.backupStart');
    assertTime(pickup.backupEnd, 'pickup.backupEnd');

    if (pickup.backupStart < pickup.end) {
      throw new TypeError('pickup.backupStart must be at or after pickup.end');
    }

    if (pickup.backupEnd <= pickup.backupStart) {
      throw new TypeError('pickup.backupEnd must be after pickup.backupStart');
    }
  }
}

export function isReady(item) {
  if (!item?.available) {
    return false;
  }

  if (item.pickup == null) {
    return true;
  }

  return item.pickup.collected === true;
}

export function missPickup(item) {
  validatePickup(item.pickup);

  if (item.pickup.collected) {
    throw new Error("Pickup has already been collected");
  }

  if (item.pickup.missed) {
    throw new Error("Pickup has already been missed");
  }

  const { backupStart, backupEnd, ...pickup } = item.pickup;

  if (backupStart !== undefined && backupEnd !== undefined) {
    pickup.start = backupStart;
    pickup.end = backupEnd;
  } else {
    pickup.missed = true;
  }

  return { ...item, pickup };
}
