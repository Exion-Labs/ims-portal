const SMALL = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = [
  "", " Thousand", " Million", " Billion", " Trillion", " Quadrillion", " Quintillion", " Sextillion", " Septillion",
  " Octillion",
];

function belowThousand(value: number): string {
  if (value >= 100) {
    const rest = value % 100;
    return `${SMALL[Math.floor(value / 100)]} Hundred${rest ? ` ${belowThousand(rest)}` : ""}`;
  }
  if (value >= 20) return `${TENS[Math.floor(value / 10)]}${value % 10 ? ` ${SMALL[value % 10]}` : ""}`;
  return SMALL[value]!;
}

/** Writes an amount in words for bills. The backend has the same rules in AmountInWords.java for the shared PDF. */
export function amountInWords(amount: number): string {
  const totalCents = Math.round(Math.abs(amount) * 100);
  const cents = totalCents % 100;
  let whole = Math.floor(totalCents / 100);
  const groups: string[] = [];
  for (let scale = 0; whole > 0; scale++, whole = Math.floor(whole / 1000)) {
    if (whole % 1000) groups.unshift(belowThousand(whole % 1000) + SCALES[scale]);
  }
  return `${groups.join(" ") || "Zero"}${cents ? ` and Cents ${belowThousand(cents)}` : ""} Only`;
}
