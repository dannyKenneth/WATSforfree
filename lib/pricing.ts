// Conservative community eligibility. Sponsor promotions have separate storage.
export function pricingConditions(text:string){
  const remaining=text
    .replace(/\bpay[ -]what[ -]you[ -]can\b/gi,' ')
    .replace(/\bno (?:additional )?purchase (?:is )?(?:required|necessary)\b/gi,' ')
    .replace(/\bno paid (?:tickets?|admission|entry|registration) (?:is )?(?:required|necessary)\b/gi,' ')
    .replace(/\b(?:at )?no (?:cost|charge)|\bfree of charge\b/gi,' ')
    .replace(/\b(?:no|without) (?:registration|admission|entry|ticket) (?:fees?|charges?|costs?)\b/gi,' ')
    .replace(/\b(?:registration|admission|entry|ticket) (?:fees?|charges?) (?:is |are )?waived\b/gi,' ');
  const requiresPurchase=/\b(?:required|mandatory|qualifying) purchase\b|\bpurchase (?:is )?required\b|\b(?:when|if|after|with) (?:you )?(?:buy|buying|purchase|purchasing|spend)\b|\bwith (?:(?:a|an|any|every|qualifying) )?(?:ticket )?purchase\b|\b(?:minimum spend|minimum order|buy one|bogo)\b/i.test(remaining);
  const requiresPaidTicket=/\bpaid (?:tickets?|admission|entry|registration)\b|\b(?:registration|admission|entry|ticket) (?:fees?|charges?|costs?) (?:is |are )?(?:required|appl(?:y|ies)|payable)\b|\b(?:tickets?|admission|entry|registration) (?:costs?|from|is|fee)?\s*[:=]?\s*\$\s*[1-9]/i.test(remaining);
  const promotion=/\bcoupons?\b|\bdiscount|\b\d+%\s*off\b|\bbogo\b|\bbuy one\b/i.test(remaining);
  // Unsupported wording is reviewed even when no dollar amount is stated.
  const uncertain=/\b(?:buy|buying|bought|purchas(?:e|es|ed|ing)|spend|spending|orders?|fees?|charges?|costs?|pay|paid|payment|paying)\b|\b(?:mandatory|required|minimum)\s+(?:donation|contribution)\b/i.test(remaining);
  return {requiresPurchase,requiresPaidTicket,promotion,uncertain};
}
