// Shared by the browser and the server; prices must match transaction-policy.as.
const item = (id, vendor, label, price, extra) => Object.freeze({ id, vendor, label, price, ...extra });

export const SHOP_ITEMS = Object.freeze([
  item('lemonade', 'Fresh Lemonade', 'Fresh lemonade', 1, { model: 1, consume: 'drink' }),
  item('snack', 'Snack Stop', 'Popcorn snack', 2, { model: 2, consume: 'eat' }),
  item('treat', 'Sweet Treats', 'Cotton candy treat', 2, { model: 3, consume: 'eat' }),
  item('poster', 'Park Souvenirs', 'Funfair Flamingo poster', 2, { model: 4, keep: 'many' }),
  item('shirt-black', 'Park Souvenirs', 'Black park logo shirt', 5, { design: 'black', keep: 'once' }),
  item('shirt-maroon', 'Park Souvenirs', 'Maroon Funfair Flamingo shirt', 5, { design: 'maroon', keep: 'once' }),
  item('shirt-gold', 'Park Souvenirs', 'Gold park logo shirt', 5, { design: 'gold', keep: 'once' })
]);

export const SHIRT_DESIGNS = Object.freeze(SHOP_ITEMS.filter(entry => entry.design).map(entry => entry.design));
export const shopItem = id => SHOP_ITEMS.find(entry => entry.id === id) || null;
export const priceLabel = price => `${price} token${price === 1 ? '' : 's'}`;
