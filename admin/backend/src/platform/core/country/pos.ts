/**
 * POS part of the country packs (docs/restaurant-os/COUNTRY-PACKS.md): money and counter conventions per country.
 * Starting values only — a company overrides any of them in settings.pos. Every other country gets its values from
 * world.ts, which also names the tax, the tax number and any fiscal rule for the receipt.
 */
import { countryInfo, type CountryInfo } from './world.js';

export interface PosCountryPack extends Omit<CountryInfo, 'country' | 'currency' | 'minor_digits' | 'cash_rounding' | 'tax_inclusive'> {
    country: string;
    currency: string;
    /** Decimal places of the currency: 0 (JPY), 2, or 3 (KWD, BHD, OMR) */
    minor_digits: number;
    /** Smallest cash step the total is rounded to when the guest pays all in cash; 0 = no rounding */
    cash_rounding: number;
    /** Menu prices include the sales tax / VAT */
    tax_inclusive: boolean;
    /** Service charge rate many venues add (0 = none by default) */
    service_charge_rate: number;
}

const NEUTRAL = { tax_name: 'Tax', tax_id_label: 'TIN', receipt_title: '', fiscal: null };
const pack = (country: string, currency: string, minor_digits: number, cash_rounding: number, tax_inclusive: boolean, service_charge_rate = 0): PosCountryPack =>
    ({ ...NEUTRAL, ...countryInfo(country), country, currency, minor_digits, cash_rounding, tax_inclusive, service_charge_rate });

export const POS_COUNTRY_PACKS: Record<string, PosCountryPack> = {
    PH: pack('PH', 'PHP', 2, 0, true, 0.1),
    SG: pack('SG', 'SGD', 2, 0, false, 0.1),
    MY: pack('MY', 'MYR', 2, 0.05, false),
    US: pack('US', 'USD', 2, 0, false),
    CA: pack('CA', 'CAD', 2, 0.05, false),
    GB: pack('GB', 'GBP', 2, 0, true),
    IE: pack('IE', 'EUR', 2, 0.05, true),
    AU: pack('AU', 'AUD', 2, 0.05, true),
    NZ: pack('NZ', 'NZD', 2, 0.1, true),
    AE: pack('AE', 'AED', 2, 0, true),
    SA: pack('SA', 'SAR', 2, 0, true),
    IN: pack('IN', 'INR', 2, 1, false),
    JP: pack('JP', 'JPY', 0, 0, true),
    DE: pack('DE', 'EUR', 2, 0, true),
    FR: pack('FR', 'EUR', 2, 0, true),
    NL: pack('NL', 'EUR', 2, 0.05, true),
    CH: pack('CH', 'CHF', 2, 0.05, true),
    SE: pack('SE', 'SEK', 2, 1, true),
    KW: pack('KW', 'KWD', 3, 0, true),
    BH: pack('BH', 'BHD', 3, 0, true),
};

/** The pack for a country: a POS pack above, else the country's values from world.ts, else neutral (2 decimals, no rounding). */
export function posCountryPack(country?: string | null): PosCountryPack {
    const code = (country ?? '').trim().toUpperCase();
    if (POS_COUNTRY_PACKS[code]) return POS_COUNTRY_PACKS[code];
    const info = countryInfo(code);
    return info ? { ...info, service_charge_rate: 0 } : pack(code, '', 2, 0, false);
}

/** Company POS settings (settings.pos) over the country pack */
export interface PosSettings extends PosCountryPack {
    service_charge: {
        rate: number;
        /** Only add it from this many covers (0 = always) */
        min_covers: number;
        /** Order types it applies to (empty = all) */
        order_types: string[];
        /** Tax category for the charge; none = not taxed */
        tax_category_id: string | null;
    };
    /** Per order type, tax category → the category to use instead (e.g. JP takeaway food 10% → 8%) */
    order_type_tax: Record<string, Record<string, string>>;
    /** A cashier may give up to this % of the bill as discount; more needs a manager (0 = every discount, 100 = never) */
    discount_approval_pct: number;
    /** Extra lines printed at the foot of every receipt (legal text, Wi-Fi password, thank-you) */
    receipt_footer: string[];
    /** per_sale: a ledger entry for every sale; daily: one summary entry per store per day (modules/pos/glDaily.ts) */
    gl_posting: 'per_sale' | 'daily';
    /** Members earn a point per spend_per_point spent and pay with points worth point_value each */
    loyalty: { enabled: boolean; spend_per_point: number; point_value: number };
    /** Guests order from the table's QR code; auto_fire sends their items straight to the kitchen */
    qr_ordering: { enabled: boolean; auto_fire: boolean };
}

export const MAX_FOOTER_LINES = 6;
const text = (v: any, d: string, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : d);

export function resolvePosSettings(settings: any): PosSettings {
    const pos = (settings && typeof settings === 'object' ? settings.pos : null) ?? {};
    const base = posCountryPack(pos.country);
    const num = (v: any, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
    const sc = pos.service_charge ?? {};
    return {
        ...base,
        minor_digits: num(pos.minor_digits, base.minor_digits),
        cash_rounding: num(pos.cash_rounding, base.cash_rounding),
        tax_inclusive: typeof pos.tax_inclusive === 'boolean' ? pos.tax_inclusive : base.tax_inclusive,
        service_charge: {
            rate: num(sc.rate, 0),
            min_covers: num(sc.min_covers, 0),
            order_types: Array.isArray(sc.order_types) ? sc.order_types.filter((t: any) => typeof t === 'string') : [],
            tax_category_id: typeof sc.tax_category_id === 'string' && sc.tax_category_id ? sc.tax_category_id : null,
        },
        discount_approval_pct: Math.min(num(pos.discount_approval_pct, 10), 100),
        gl_posting: pos.gl_posting === 'daily' ? 'daily' : 'per_sale',
        qr_ordering: { enabled: pos.qr_ordering?.enabled === true, auto_fire: pos.qr_ordering?.auto_fire === true },
        loyalty: {
            enabled: pos.loyalty?.enabled === true,
            spend_per_point: num(pos.loyalty?.spend_per_point, 0) || 100,
            point_value: num(pos.loyalty?.point_value, 0) || 1,
        },
        tax_name: text(pos.tax_name, base.tax_name, 20) || base.tax_name,
        tax_id_label: text(pos.tax_id_label, base.tax_id_label, 20) || base.tax_id_label,
        receipt_title: text(pos.receipt_title, base.receipt_title, 40),
        receipt_footer: (Array.isArray(pos.receipt_footer) ? pos.receipt_footer : []).filter((l: any) => typeof l === 'string' && l.trim())
            .slice(0, MAX_FOOTER_LINES).map((l: string) => l.trim().slice(0, 120)),
        order_type_tax: Object.fromEntries(Object.entries(pos.order_type_tax && typeof pos.order_type_tax === 'object' ? pos.order_type_tax : {})
            .map(([type, map]: [string, any]) => [type, Object.fromEntries(Object.entries(map && typeof map === 'object' ? map : {})
                .filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1]))])),
    };
}
