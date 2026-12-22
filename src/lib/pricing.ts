export type OfferPrices = {
  1: number;
  2: number;
  3: number;
};

export function calculateOfferAmount(quantity: number, prices: OfferPrices) {
  const completeSets = Math.floor(quantity / 3);
  const remainder = quantity % 3;

  return (
    completeSets * prices[3] +
    (remainder === 2 ? prices[2] : remainder === 1 ? prices[1] : 0)
  );
}
