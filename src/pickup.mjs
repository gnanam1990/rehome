const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ALLOWED_KEYS = new Set(['start', 'end', 'backupStart', 'backupEnd', 'collected']);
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
