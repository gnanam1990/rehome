const AVAILABLE = 'available';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidOwner(value) {
  return isNonEmptyString(value) || (typeof value === 'number' && Number.isFinite(value));
}

function isValidId(value) {
  return isNonEmptyString(value) || (typeof value === 'number' && Number.isFinite(value));
}

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function normalizeText(value) {
  return value.trim().toLowerCase();
}

function isValidNeed(need) {
  return isRecord(need)
    && isValidOwner(need.owner)
    && isNonEmptyString(need.kind)
    && isNonEmptyString(need.city)
    && isPositiveInteger(need.width)
    && isPositiveInteger(need.depth)
    && isNonNegativeInteger(need.budget);
}

function isValidOffer(offer) {
  return isRecord(offer)
    && isValidId(offer.id)
    && isValidOwner(offer.owner)
    && isNonEmptyString(offer.kind)
    && isNonEmptyString(offer.city)
    && isPositiveInteger(offer.width)
    && isPositiveInteger(offer.depth)
    && isNonNegativeInteger(offer.price)
    && offer.status === AVAILABLE;
}

function compareIds(left, right) {
  if (typeof left === 'number' && typeof right === 'number') {
    return left < right ? -1 : left > right ? 1 : 0;
  }
  const leftText = String(left);
  const rightText = String(right);
  return leftText < rightText ? -1 : leftText > rightText ? 1 : 0;
}

function unusedFootprint(offer, needArea) {
  return needArea - BigInt(offer.width) * BigInt(offer.depth);
}

export function rankOffers(offers, need) {
  if (!Array.isArray(offers) || !isValidNeed(need)) {
    return [];
  }

  const needKind = normalizeText(need.kind);
  const needCity = normalizeText(need.city);
  const needArea = BigInt(need.width) * BigInt(need.depth);

  const matches = offers.filter((offer) => {
    if (!isValidOffer(offer)) {
      return false;
    }
    if (offer.owner === need.owner) {
      return false;
    }
    if (normalizeText(offer.kind) !== needKind || normalizeText(offer.city) !== needCity) {
      return false;
    }
    return offer.width <= need.width
      && offer.depth <= need.depth
      && offer.price <= need.budget;
  });

  matches.sort((left, right) => {
    if (left.price !== right.price) {
      return left.price - right.price;
    }
    const leftUnused = unusedFootprint(left, needArea);
    const rightUnused = unusedFootprint(right, needArea);
    if (leftUnused !== rightUnused) {
      return leftUnused < rightUnused ? -1 : 1;
    }
    return compareIds(left.id, right.id);
  });

  return matches;
}
