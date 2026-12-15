/**
 * Discounts the law gives certain guests, by country. Philippines: senior citizens (RA 9994) and persons with
 * disability (RA 10754) get 20% off and no VAT on what they eat; at a shared table whose plates can't be told apart,
 * on their share of the bill (holders ÷ guests). The holder's name and ID go on the invoice. Not a manager's
 * discount: it needs no approval, only the ID.
 */
export type StatutoryRule = { kind: string; label: string; rate: number; vat_exempt: boolean; id_label: string };
export type StatutoryHolder = { kind: string; name: string; id_no: string };
export type StatutoryInput = { holders: StatutoryHolder[]; guests?: number | null };
export type StatutorySummary = {
    holders: (StatutoryHolder & { label: string })[];
    guests: number;
    /** Part of each line the holders' share covers */
    share: number;
    discount: number;
    vat_removed: number;
    /** Price of the holders' share before tax, after the discount: sold VAT-exempt */
    vat_exempt_sales: number;
};

export const STATUTORY_RULES: Record<string, StatutoryRule[]> = {
    PH: [
        { kind: 'senior', label: 'Senior citizen', rate: 0.2, vat_exempt: true, id_label: 'OSCA / senior citizen ID' },
        { kind: 'pwd', label: 'PWD', rate: 0.2, vat_exempt: true, id_label: 'PWD ID' },
    ],
};
export const statutoryRules = (country: string) => STATUTORY_RULES[country] ?? [];

/** Checks the holders against the country's rules; the guests default to the holders (each pays for themselves) */
export function checkStatutory(country: string, input: StatutoryInput | null | undefined) {
    if (!input?.holders?.length) return null;
    const rules = statutoryRules(country);
    if (!rules.length) throw new Error('No senior citizen / PWD discount in this country');
    if (input.holders.length > 50) throw new Error('Too many cardholders on one bill');
    const holders = input.holders.map((h) => {
        const rule = rules.find((r) => r.kind === h.kind);
        if (!rule) throw new Error(`Unknown discount card "${h.kind}"`);
        const name = (h.name ?? '').trim().slice(0, 80);
        const id_no = (h.id_no ?? '').trim().slice(0, 40);
        if (!name) throw new Error(`Enter the ${rule.label.toLowerCase()}'s name`);
        if (!id_no) throw new Error(`Enter the ${rule.id_label}`);
        return { kind: rule.kind, name, id_no, label: rule.label, rule };
    });
    if (new Set(holders.map((h) => `${h.kind}:${h.id_no.toLowerCase()}`)).size !== holders.length) throw new Error('The same ID is on the bill twice');
    const guests = Math.max(holders.length, Math.floor(Number(input.guests) || 0) || holders.length);
    return { holders, guests };
}

type Line = { net: number; tax: number; discount: number | string | { toString(): string } };
/**
 * Takes the holders' share off every line: their VAT is removed and their price before tax gets the rate off. Lines
 * keep how much of them was sold VAT-exempt (vat_exempt) for the receipt's tax per rate and BIR's summary.
 * Applied after the till's own discounts, on what the guest would otherwise pay.
 */
export function applyStatutory<T extends Line>(lines: T[], checked: NonNullable<ReturnType<typeof checkStatutory>>): { lines: (T & { vat_exempt: number })[]; summary: StatutorySummary } {
    const share = checked.holders.length / checked.guests;
    // Several kinds on one bill share the same rule in the Philippines; a mixed-rate country would weigh them
    const rate = checked.holders.reduce((s, h) => s + h.rule.rate, 0) / checked.holders.length;
    const vatExempt = checked.holders.every((h) => h.rule.vat_exempt);
    let discount = 0, vatRemoved = 0, exemptSales = 0;
    const out = lines.map((l) => {
        const base = l.net * share;
        const off = +(base * rate).toFixed(4);
        const removed = vatExempt ? +(l.tax * share).toFixed(4) : 0;
        const exempt = vatExempt ? +(base - off).toFixed(4) : 0;
        discount += off; vatRemoved += removed; exemptSales += exempt;
        return { ...l, net: +(l.net - off).toFixed(4), tax: +(l.tax - removed).toFixed(4), discount: +(Number(l.discount) + off).toFixed(4), vat_exempt: exempt };
    });
    return {
        lines: out,
        summary: {
            holders: checked.holders.map(({ rule, ...h }) => h), guests: checked.guests, share: +share.toFixed(6),
            discount: +discount.toFixed(4), vat_removed: +vatRemoved.toFixed(4), vat_exempt_sales: +exemptSales.toFixed(4),
        },
    };
}

/**
 * A statutory discount's amounts at the currency's decimals, made to add up: the price (gross) and what was paid
 * (net) round on their own, the VAT too, and the discount is what is left, so 2.50 less 0.27 VAT less 0.44 is 1.79
 * where rounding each of 0.2679, 0.4464 and 1.7857 would make it 2.51. Receipts and the sales book show these.
 */
export function statutoryAmounts(st: { discount: number; vat_removed: number; vat_exempt_sales: number }, digits: number) {
    const r = (n: number) => +n.toFixed(digits);
    const gross = r(st.vat_exempt_sales + st.discount + st.vat_removed), vat_exempted = r(st.vat_removed), net = r(st.vat_exempt_sales);
    return { gross, vat_exempted, sales_less_vat: r(gross - vat_exempted), discount: r(gross - vat_exempted - net), net };
}
