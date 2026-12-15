export function receipt(offer, fee) {
  const items = offer.items.map(({ name, width, depth, height, price }) => ({
    name,
    width,
    depth,
    height,
    price,
  }));

  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const delivery = fee * items.length;

  return {
    name: offer.name,
    status: offer.status,
    items,
    subtotal,
    delivery,
    total: subtotal + delivery,
  };
}