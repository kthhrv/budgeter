// Pure helpers for the nursery cost calculator. Used by NurseryPage and by the
// budget tab's "Sync from Nursery" button on linked items.

import { computeChildcare, termClubBills } from './childcareCalc';

// ------------------------- Fee data -------------------------

// Busy Bees Tunbridge Wells fee sheets, oldest first. Each applies from its
// `from` month (YYYY-MM) until the next one; `feesFor(monthKey)` picks the
// right one, so past months keep the rates they were invoiced at. Add a new
// entry when a new fee sheet arrives rather than editing an old one.
//   (first): rates up to Dec 2026, as on the fee sheet effective 1 Sep 2026.
//   2027-01: fee sheet effective 1 Jan 2027 — standard rates and food up,
//            consumables unchanged.
export const FEE_SHEETS = [
    {
        from: '2000-01',
        standard: {
            '0-2': { fullDay: 91.50, morning: 47.50, afternoon: 47.50, fullWeek: 356.00 },
            '2-3': { fullDay: 79.00, morning: 45.50, afternoon: 45.50, fullWeek: 356.00 },
            '3-5': { fullDay: 79.00, morning: 45.50, afternoon: 45.50, fullWeek: 356.00 },
        },
        foodConsumables: {
            fullDay:   { food: 10.50, consumables: 1.50 },
            morning:   { food:  6.80, consumables: 0.75 },
            afternoon: { food:  3.70, consumables: 0.75 },
        },
    },
    {
        from: '2027-01',
        standard: {
            '0-2': { fullDay: 96.00, morning: 50.00, afternoon: 50.00, fullWeek: 372.50 },
            '2-3': { fullDay: 83.00, morning: 48.00, afternoon: 48.00, fullWeek: 372.50 },
            '3-5': { fullDay: 83.00, morning: 48.00, afternoon: 48.00, fullWeek: 372.50 },
        },
        foodConsumables: {
            fullDay:   { food: 10.85, consumables: 1.50 },
            morning:   { food:  7.05, consumables: 0.75 },
            afternoon: { food:  3.80, consumables: 0.75 },
        },
    },
];

/**
 * Fees in force for `monthKey` (YYYY-MM): standard session rates by age
 * bracket, food/consumables per session, and the full-week hourly rate (the
 * full-week price over its 50 hours — £7.12 on 2026 rates, £7.45 from 2027).
 */
export function feesFor(monthKey) {
    let sheet = FEE_SHEETS[0];
    for (const s of FEE_SHEETS) if (s.from <= monthKey) sheet = s;
    return {
        standard: sheet.standard,
        foodConsumables: sheet.foodConsumables,
        fullWeekHourly: sheet.standard['2-3'].fullWeek / 50,
    };
}

// Gaspard leaves nursery when his school-childcare model starts; from then his
// costs are computed by childcareCalc.js and shown on the Childcare tab.
export const GASPARD_CARE_START_DEFAULT = '2026-09';

// Ellis's date of birth — his nursery age bracket (and therefore the rate) is
// derived from it per displayed month, so the 2–3 → 3–5 move happens by
// itself the month after he turns 3 (June 2027).
export const ELLIS_DOB = '2024-05-23';

/** Nursery age bracket for a child on the 1st of `monthKey`, from an ISO DOB. */
export function ageBracketFor(dobIso, monthKey) {
    const [by, bm, bd] = dobIso.split('-').map(Number);
    const [y, m] = monthKey.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    let age = first.getFullYear() - by;
    if (first.getMonth() + 1 < bm || (first.getMonth() + 1 === bm && 1 < bd)) age -= 1;
    return age < 2 ? '0-2' : age < 3 ? '2-3' : '3-5';
}

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export const SESSION_OPTIONS = [
    { value: 'none',      label: 'Not attending' },
    { value: 'morning',   label: 'Morning (8am–1pm)' },
    { value: 'afternoon', label: 'Afternoon (1pm–6pm)' },
    { value: 'fullDay',   label: 'Full Day (8am–6pm)' },
];

export const BANK_HOLIDAYS = new Set([
    // 2026
    '2026-01-01', '2026-04-03', '2026-04-06',
    '2026-05-04', '2026-05-25', '2026-08-31',
    '2026-12-25', '2026-12-28',
    // 2027
    '2027-01-01', '2027-03-26', '2027-03-29',
    '2027-05-03', '2027-05-31', '2027-08-30',
    '2027-12-27', '2027-12-28',
]);

export const ymd = (y, m, d) =>
    `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// Inclusive ISO date range → array of ISO dates (weekends included; only
// weekdays are ever looked up).
function isoRange(fromIso, toIso) {
    const out = [];
    const [fy, fm, fd] = fromIso.split('-').map(Number);
    const [ty, tm, td] = toIso.split('-').map(Number);
    const end = new Date(ty, tm - 1, td);
    for (let d = new Date(fy, fm - 1, fd); d <= end; d.setDate(d.getDate() + 1)) {
        out.push(ymd(d.getFullYear(), d.getMonth(), d.getDate()));
    }
    return out;
}

// Days on which funding is NOT applied and the standard (non-funded) daily
// rate is charged instead. Funded hours are stretched over 50 weeks, so each
// funding year (Sep–Aug) has two non-funded weeks, whose dates the nursery
// sets per year on its fee sheet. Add each new year's dates here when the
// fee sheet arrives.
//   2025/26: 25–31 Dec 2025 and 1–7 Apr 2026 (the rule this model started with).
//   2026/27: 5–9 Apr 2027, 3–7 May 2027, and 31 Aug 2027 (working-day count
//            to 31 Aug) — Busy Bees Tunbridge Wells fee sheet effective
//            1 Sep 2026. Christmas 2026 is funded as normal (invoice 1240222).
export const NON_FUNDED_DAYS = new Set([
    ...isoRange('2025-12-25', '2025-12-31'),
    ...isoRange('2026-04-01', '2026-04-07'),
    ...isoRange('2027-04-05', '2027-04-09'),
    ...isoRange('2027-05-03', '2027-05-07'),
    '2027-08-31',
]);

// Count each weekday's occurrences in the month, split into funded days,
// non-funded ("standard") days, and bank holidays. A bank holiday that falls
// on a non-funded day is charged at the standard rate like the rest of that
// week, so it is counted as standard only — `bankHols` is always a subset of
// `funded`, which `nFundNorm = nFunded - nBankHols` relies on.
export function weekdayCountsFor(year, monthIdx) {
    const counts = { funded: [0, 0, 0, 0, 0], standard: [0, 0, 0, 0, 0], bankHols: [0, 0, 0, 0, 0] };
    const days = new Date(year, monthIdx + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
        const dow = new Date(year, monthIdx, d).getDay();
        if (dow < 1 || dow > 5) continue;
        const wd = dow - 1;
        const iso = ymd(year, monthIdx, d);
        if (NON_FUNDED_DAYS.has(iso)) {
            counts.standard[wd]++;
        } else {
            counts.funded[wd]++;
            if (BANK_HOLIDAYS.has(iso)) counts.bankHols[wd]++;
        }
    }
    return counts;
}

// ------------------------- Helpers -------------------------

export const sessionHours = (t) => t === 'fullDay' ? 10 : (t === 'morning' || t === 'afternoon') ? 5 : 0;

export function sessionCost(type, ageBracket, fundedHours, fullWeekModel, fees) {
    if (type === 'none') return { base: 0, fc: 0, total: 0 };
    const rates = fees.standard[ageBracket];
    const fc = fees.foodConsumables[type];
    const hrs = sessionHours(type);
    const stdPrice = rates[type];

    // Stretched/full-week families pay the full-week hourly on every chargeable
    // hour, including days that happen to receive no funding allocation (e.g.
    // Thu/Fri when the 30-hour entitlement is consumed on earlier weekdays).
    // Falling back to stdPrice on zero-funded days would overcount those days.
    const funded = Math.max(0, fundedHours || 0);
    const hourly = fullWeekModel ? fees.fullWeekHourly : stdPrice / hrs;
    const nonFunded = hrs - funded;
    const frac = funded / hrs;
    const base = nonFunded * hourly;
    const fcCost = (fc.food + fc.consumables) * frac;
    return { base, fc: fcCost, total: base + fcCost };
}

export function allocateFunding(schedule, totalFunded) {
    const allocated = [0, 0, 0, 0, 0];
    if (!totalFunded) return allocated;

    const priority = { afternoon: 3, morning: 2, fullDay: 1 };
    const indexed = schedule
        .map((t, i) => ({ t, i }))
        .filter(x => x.t !== 'none')
        .sort((a, b) => priority[b.t] - priority[a.t]);

    let remaining = totalFunded;

    for (const s of indexed) {
        const need = sessionHours(s.t);
        if (remaining + 1e-9 >= need) {
            allocated[s.i] = need;
            remaining -= need;
        }
    }

    if (remaining > 1e-9) {
        for (const s of indexed) {
            if (allocated[s.i] === 0) {
                const apply = Math.min(remaining, sessionHours(s.t));
                allocated[s.i] = apply;
                remaining -= apply;
                if (remaining <= 1e-9) break;
            }
        }
    }

    return allocated;
}

export function weeklyStretched(schedule, ageBracket, scheme, fullWeekModel, fees) {
    const totalFunded = scheme === '30hr' ? 22.8 : scheme === '15hr' ? 11.4 : 0;
    const allocated = allocateFunding(schedule, totalFunded);
    const parts = schedule.map((t, i) => sessionCost(t, ageBracket, allocated[i], fullWeekModel, fees));
    return {
        daily:     parts.map(p => p.total),
        dailyNoFC: parts.map(p => p.base),
        dailyFC:   parts.map(p => p.fc),
        allocated,
        total:     parts.reduce((a, p) => a + p.total, 0),
    };
}

export function weeklyStandard(schedule, ageBracket, fees) {
    const rates = fees.standard[ageBracket];
    const daily = schedule.map(s => s === 'none' ? 0 : (s === 'fullDay' ? rates.fullDay : rates.morning));
    return { daily, total: daily.reduce((a, b) => a + b, 0) };
}

// ------------------------- Per-month effective settings -------------------------

const NO_SCHEDULE = ['none', 'none', 'none', 'none', 'none'];
export const FULL_WEEK = ['fullDay', 'fullDay', 'fullDay', 'fullDay', 'fullDay'];

// Given the saved nursery settings blob and a month key (YYYY-MM), produce the
// effective per-section values for that month. Attendance is fixed: nursery
// children go full week, full days (the per-day selector and month overrides
// were removed from the UI — stored overrides are ignored).
export function effectiveForMonth(settings, monthKey) {
    // Gaspard leaves nursery when his school-childcare model kicks in. From
    // startMonth his nursery schedule is forced empty so he drops out of the
    // invoice and the TFC cap engine everywhere at once; before it, nursery is
    // unchanged. His post-switch costs live on the Childcare tab.
    const startMonth = settings.childcare?.startMonth ?? GASPARD_CARE_START_DEFAULT;
    const gaspardInNursery = monthKey < startMonth;

    return {
        // Ellis's bracket follows his birthday rather than a setting.
        ellis:           { ...settings.ellis, ageBracket: ageBracketFor(ELLIS_DOB, monthKey) },
        gaspard:         settings.gaspard,
        ellisSchedule:   FULL_WEEK,
        gaspardSchedule: gaspardInNursery ? FULL_WEEK : NO_SCHEDULE,
        gaspardInNursery,
        // Billing model is fixed: always the full-week model with tax-free
        // childcare applied (the per-month billing toggle was removed from the UI).
        taxFree:         true,
        fullWeekModel:   true,
    };
}

// ------------------------- TFC entitlement period (£500 cap) -------------------------

// HMRC Tax-Free Childcare adds a 20% top-up capped at £500 per child per
// 3-month entitlement period. Crucially, those periods are PERSONAL to each
// child's account (keyed to their application / 3-monthly reconfirmation date)
// and the cap is measured on the PAYMENT date, not attendance. The nursery
// invoice is paid on the 28th of the month before attendance (the 28 Jul
// payment funds August attendance), so we bucket each month's top-up by the
// entitlement period its payment lands in.
//
// Anchors below are the day-of-month + phase each child's period recurs on.
// Ellis reconfirms on the 31st in Jan/Apr/Jul/Oct; Gaspard on the 20th in
// Feb/May/Aug/Nov. If HMRC ever shifts a period (e.g. a missed reconfirmation),
// update the anchor here.
//
// Because the invoice is paid on the 28th — BEFORE Ellis's 31st reset — a
// payment made in one of his anchor months still draws on the outgoing
// period, so his payment buckets are Feb–Apr / May–Jul / Aug–Oct / Nov–Jan
// (attendance Mar–May / Jun–Aug / Sep–Nov / Dec–Feb). Gaspard's 20th reset
// precedes the pay day, so his buckets start in his anchor months as written.
export const TFC_QUARTERLY_CAP = 500;
export const TFC_PAY_DAY = 28; // day of the prior month the invoice is paid
export const TFC_ANCHORS = {
    ellis:   { month: 1, day: 31 }, // 31 Jan → Jan/Apr/Jul/Oct
    gaspard: { month: 5, day: 20 }, // 20 May → Feb/May/Aug/Nov
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const daysInMonth = (y, m1) => new Date(y, m1, 0).getDate(); // m1 is 1-12

// Absolute month index (…, 24252 for 2021-01, …) and back again. We work in
// whole months rather than calendar dates: an entitlement period is exactly 3
// consecutive PAYMENT months, so month arithmetic avoids the day-clamping
// ambiguity of a month-end anchor (e.g. the 31st) versus a mid-month pay day.
const monthIndexOf = (monthKey) => {
    const [y, m] = monthKey.split('-').map(Number);
    return y * 12 + (m - 1);
};
const monthKeyOf = (idx) => `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;

// The payment for attendance month `attIdx` is made in the previous month.
const payIndexOf = (attIdx) => attIdx - 1;

// The payment-month index at which the entitlement period containing `payIdx`
// begins, given an anchor month (1-12). Period starts recur every 3 months in
// phase with the anchor.
function periodStartPayIndex(payIdx, anchor) {
    // A payment made on TFC_PAY_DAY of an anchor month lands BEFORE that
    // month's reset when the anchor day is later in the month than the pay
    // day, so phase the 3-month grouping off the previous month.
    const effIdx = anchor.day > TFC_PAY_DAY ? payIdx - 1 : payIdx;
    const payMonth1to12 = (effIdx % 12) + 1;
    const offset = (((payMonth1to12 - anchor.month) % 3) + 3) % 3;
    return payIdx - offset;
}

// Human label for the period a payment-month index falls in, formatted as the
// HMRC-style entitlement window, e.g. "20 May – 19 Aug 2026".
function periodLabelFor(payIdx, anchor) {
    const startPay = periodStartPayIndex(payIdx, anchor);
    // When the anchor day is after the pay day the period's reset date falls
    // in the month BEFORE its first payment month (e.g. payments Aug/Sep/Oct
    // sit inside the 31 Jul – 30 Oct window).
    const labelStart = anchor.day > TFC_PAY_DAY ? startPay - 1 : startPay;
    const sy = Math.floor(labelStart / 12), sm = (labelStart % 12) + 1;
    const sd = Math.min(anchor.day, daysInMonth(sy, sm));
    const start = new Date(sy, sm - 1, sd);
    const ny = Math.floor((labelStart + 3) / 12), nm = ((labelStart + 3) % 12) + 1;
    const nd = Math.min(anchor.day, daysInMonth(ny, nm));
    const last = new Date(ny, nm - 1, nd - 1); // day before the next period starts
    const fmt = (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
    return `${fmt(start)} – ${fmt(last)} ${last.getFullYear()}`;
}

// Attendance months (before `monthKey`) whose payment lands in the SAME
// entitlement period as monthKey's payment — i.e. the prior months that have
// already consumed part of this period's £500 cap.
function priorAttendanceMonths(monthKey, anchor) {
    const payIdx = payIndexOf(monthIndexOf(monthKey));
    const startPay = periodStartPayIndex(payIdx, anchor);
    const prior = [];
    for (let p = startPay; p < payIdx; p++) {
        prior.push(monthKeyOf(p + 1)); // attendance month = payment month + 1
    }
    return prior;
}

// Cheap per-child invoice computation for a single month (no MIL/TFC). Used
// both inside computeMonthSummary and to walk prior months for the cap.
function rawInvoicedForMonth(settings, monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    const year = y, monthIdx = m - 1;
    const eff = effectiveForMonth(settings, monthKey);
    const fees = feesFor(monthKey);
    const weekdayCounts = weekdayCountsFor(year, monthIdx);

    const ellisStretched   = weeklyStretched(eff.ellisSchedule,   eff.ellis.ageBracket,   eff.ellis.scheme,   eff.fullWeekModel, fees);
    const ellisStandard    = weeklyStandard (eff.ellisSchedule,   eff.ellis.ageBracket, fees);
    const gaspardStretched = weeklyStretched(eff.gaspardSchedule, eff.gaspard.ageBracket, eff.gaspard.scheme, eff.fullWeekModel, fees);
    const gaspardStandard  = weeklyStandard (eff.gaspardSchedule, eff.gaspard.ageBracket, fees);
    const eSib = eff.ellis.siblingDiscount   ? 0.90 : 1.00;
    const gSib = eff.gaspard.siblingDiscount ? 0.90 : 1.00;

    let ellisInvoiced = 0, gaspardInvoiced = 0;
    for (let i = 0; i < 5; i++) {
        const nFunded   = weekdayCounts.funded[i];
        const nStandard = weekdayCounts.standard[i];
        const nBankHols = weekdayCounts.bankHols[i];
        const nFundNorm = Math.max(0, nFunded - nBankHols);
        const eBase = nFundNorm * ellisStretched.dailyNoFC[i]   + nBankHols * ellisStretched.dailyNoFC[i]   + nStandard * ellisStandard.daily[i];
        const gBase = nFundNorm * gaspardStretched.dailyNoFC[i] + nBankHols * gaspardStretched.dailyNoFC[i] + nStandard * gaspardStandard.daily[i];
        const eFC   = nFundNorm * ellisStretched.dailyFC[i];
        const gFC   = nFundNorm * gaspardStretched.dailyFC[i];
        ellisInvoiced   += eBase * eSib + eFC;
        gaspardInvoiced += gBase * gSib + gFC;
    }

    for (const a of (settings.adhoc || [])) {
        if (!a.date) continue;
        const [yy, mm] = a.date.split('-').map(Number);
        if (yy !== year || mm - 1 !== monthIdx) continue;
        const rates = fees.standard[a.ageBracket];
        const cost = a.type === 'fullDay' ? rates.fullDay : rates.morning;
        if (a.child === 'ellis')   ellisInvoiced   += cost * eSib;
        if (a.child === 'gaspard') gaspardInvoiced += cost * gSib;
    }

    return { ellisInvoiced, gaspardInvoiced, taxFree: eff.taxFree };
}

// For the given attendance month, walk the prior months whose payment shares
// the same (per-child) entitlement period to determine how much of each
// child's £500 cap has already been consumed, then compute the cap-aware
// saving for the current month. Each child is evaluated on its own anchor, so
// the two can be in different periods in the same calendar month.
function childSavingForMonth(settings, childKey, monthKey) {
    const anchor = TFC_ANCHORS[childKey];
    const invKey = childKey === 'ellis' ? 'ellisInvoiced' : 'gaspardInvoiced';
    const prior = priorAttendanceMonths(monthKey, anchor);

    let used = 0;
    for (const pk of prior) {
        const raw = rawInvoicedForMonth(settings, pk);
        if (!raw.taxFree) continue;
        used += Math.max(0, Math.min(raw[invKey] * 0.20, TFC_QUARTERLY_CAP - used));
    }

    const current = rawInvoicedForMonth(settings, monthKey);
    const saving = current.taxFree
        ? Math.max(0, Math.min(current[invKey] * 0.20, TFC_QUARTERLY_CAP - used))
        : 0;

    return {
        saving,
        usedBefore: used,
        periodLabel: periodLabelFor(payIndexOf(monthIndexOf(monthKey)), anchor),
        periodMonths: [...prior, monthKey],
    };
}

export function tfcSavingForMonth(settings, monthKey) {
    const ellis   = childSavingForMonth(settings, 'ellis',   monthKey);
    const gaspard = childSavingForMonth(settings, 'gaspard', monthKey);
    return {
        ellisSaving:        ellis.saving,
        gaspardSaving:      gaspard.saving,
        ellisUsedBefore:    ellis.usedBefore,
        gaspardUsedBefore:  gaspard.usedBefore,
        ellisPeriodLabel:   ellis.periodLabel,
        gaspardPeriodLabel: gaspard.periodLabel,
        ellisPeriodMonths:  ellis.periodMonths,
        gaspardPeriodMonths: gaspard.periodMonths,
    };
}

// ------------------------- Headline computation -------------------------

// Compute the full month breakdown for the nursery calculator: per-weekday
// rows, ad-hoc rows, totals, and the headline TFC figures. Used by both the
// Nursery tab (for the breakdown table + headline cards) and the Budget tab
// (for the auto-sync via `totalTFC`).
//
// Returns:
//   { year, monthIdx, monthLabel, daysInMonth, weekdayCounts,
//     ellis: {...effective}, gaspard: {...effective},
//     monthlyDaily: per-weekday breakdown,
//     monthAdhocs:  per-ad-hoc rows,
//     monthly:      { gross, tfSaving, parentOOP },
//     ellisInvoiced, gaspardInvoiced, totalInvoiced,
//     ellisTFC, gaspardTFC, totalTFC,
//     tfc: per-child saving + cap diagnostics,
//     effective: full effective settings for the month }
export function computeMonthSummary(settings, date) {
    const year = date.getFullYear();
    const monthIdx = date.getMonth();
    const monthLabel = date.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
    const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const eff = effectiveForMonth(settings, monthKey);
    const fees = feesFor(monthKey);

    // Weekday occurrences (split into funded days, non-funded "standard" days
    // per NON_FUNDED_DAYS, and bank holidays) for the month.
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const weekdayCounts = weekdayCountsFor(year, monthIdx);

    const ellisStretched   = weeklyStretched(eff.ellisSchedule,   eff.ellis.ageBracket,   eff.ellis.scheme,   eff.fullWeekModel, fees);
    const ellisStandard    = weeklyStandard (eff.ellisSchedule,   eff.ellis.ageBracket, fees);
    const gaspardStretched = weeklyStretched(eff.gaspardSchedule, eff.gaspard.ageBracket, eff.gaspard.scheme, eff.fullWeekModel, fees);
    const gaspardStandard  = weeklyStandard (eff.gaspardSchedule, eff.gaspard.ageBracket, fees);

    const eSib = eff.ellis.siblingDiscount   ? 0.90 : 1.00;
    const gSib = eff.gaspard.siblingDiscount ? 0.90 : 1.00;

    // Phase 1: per-day / per-adhoc raw amounts. The sibling discount applies
    // only to the chargeable-hours portion (matching the nursery's invoices) —
    // food and consumables are billed at full price regardless.
    const rawDaily = [0, 1, 2, 3, 4].map(i => {
        const nFunded   = weekdayCounts.funded[i];
        const nStandard = weekdayCounts.standard[i];
        const nBankHols = weekdayCounts.bankHols[i];
        const nFundNorm = Math.max(0, nFunded - nBankHols);
        const occurrences = nFunded + nStandard;
        const eBase = nFundNorm * ellisStretched.dailyNoFC[i]   + nBankHols * ellisStretched.dailyNoFC[i]   + nStandard * ellisStandard.daily[i];
        const gBase = nFundNorm * gaspardStretched.dailyNoFC[i] + nBankHols * gaspardStretched.dailyNoFC[i] + nStandard * gaspardStandard.daily[i];
        const eFC   = nFundNorm * ellisStretched.dailyFC[i];
        const gFC   = nFundNorm * gaspardStretched.dailyFC[i];
        const eMonthlyGross = eBase + eFC;
        const gMonthlyGross = gBase + gFC;
        const eMonthlyNet = eBase * eSib + eFC;
        const gMonthlyNet = gBase * gSib + gFC;
        return {
            eFundedType: eff.ellisSchedule[i],
            gFundedType: eff.gaspardSchedule[i],
            eFundedHrs: ellisStretched.allocated[i],
            gFundedHrs: gaspardStretched.allocated[i],
            nFunded, nStandard, nBankHols, nFundNorm, occurrences,
            eMonthlyGross, eMonthlyNet, gMonthlyGross, gMonthlyNet,
        };
    });

    const rawAdhocs = (settings.adhoc || []).filter(a => {
        if (!a.date) return false;
        const [yy, mm] = a.date.split('-').map(Number);
        return yy === year && (mm - 1) === monthIdx;
    }).map(a => {
        const rates = fees.standard[a.ageBracket];
        const cost = a.type === 'fullDay' ? rates.fullDay : rates.morning;
        const eGross = a.child === 'ellis'   ? cost : 0;
        const gGross = a.child === 'gaspard' ? cost : 0;
        const eNet = eGross * eSib;
        const gNet = gGross * gSib;
        const [yy, mm, dd] = a.date.split('-').map(Number);
        const dow = new Date(yy, mm - 1, dd).getDay();
        const wd = (dow >= 1 && dow <= 5) ? dow - 1 : -1;
        return { ...a, wd, cost, eGross, gGross, eNet, gNet };
    });

    const ellisInvoiced   = rawDaily.reduce((s, m) => s + m.eMonthlyNet, 0) + rawAdhocs.reduce((s, a) => s + a.eNet, 0);
    const gaspardInvoiced = rawDaily.reduce((s, m) => s + m.gMonthlyNet, 0) + rawAdhocs.reduce((s, a) => s + a.gNet, 0);

    // Phase 2: per-child TFC factor with quarterly cap (per child, periods
    // reset on 1 May for both kids).
    const cap = tfcSavingForMonth(settings, monthKey);
    const eEffMult = ellisInvoiced   > 0 ? (ellisInvoiced   - cap.ellisSaving)   / ellisInvoiced   : 1;
    const gEffMult = gaspardInvoiced > 0 ? (gaspardInvoiced - cap.gaspardSaving) / gaspardInvoiced : 1;

    // Phase 3: complete per-day / per-adhoc rows with parent pay. Per-child
    // TFC factors apply uniformly across the month (the cap is a
    // monthly/period-level constraint, distributed proportionally per day).
    const monthlyDaily = rawDaily.map((md) => {
        const combined  = md.eMonthlyNet + md.gMonthlyNet;
        const parentPay = md.eMonthlyNet * eEffMult + md.gMonthlyNet * gEffMult;
        return { ...md, combined, parentPay };
    });

    const monthAdhocs = rawAdhocs.map(a => {
        const combined  = a.eNet + a.gNet;
        const parentPay = a.eNet * eEffMult + a.gNet * gEffMult;
        return { ...a, combined, parentPay };
    });

    const sumDaily = (key) => monthlyDaily.reduce((s, m) => s + m[key], 0);
    const sumAdhoc = (key) => monthAdhocs.reduce((s, a) => s + a[key], 0);

    const totalInvoiced = ellisInvoiced + gaspardInvoiced;
    const gross         = sumDaily('combined')  + sumAdhoc('combined');
    const parentOOP     = sumDaily('parentPay') + sumAdhoc('parentPay');
    const tfSaving      = cap.ellisSaving + cap.gaspardSaving;

    // Gaspard's childcare feeds two budget lines. Before the school switch he's
    // in nursery, so his nursery net goes to the recurring line and holiday is 0.
    // After, the recurring line = after-school, holiday = its own line.
    const ellisNurseryNet   = ellisInvoiced   - cap.ellisSaving;
    const gaspardNurseryNet = gaspardInvoiced - cap.gaspardSaving;
    const childcare         = eff.gaspardInNursery ? null : computeChildcare(settings, monthKey);
    const gaspardCareNet    = eff.gaspardInNursery ? gaspardNurseryNet : childcare.termNet;
    const gaspardHolidayNet = eff.gaspardInNursery ? 0 : childcare.holidayNet;
    // Term-time clubs are paid up front each half-term, so their line is the
    // bill landing this month (zero in between), not the attendance cost.
    const gaspardTermClubNet = eff.gaspardInNursery ? 0 : termClubBills(settings, monthKey).total;
    // Gaspard's budget line ('gaspard_childcare'): everything of his for the
    // month, with term-time clubs counted as attendance (sessions that month),
    // not bills — the money sits in his own pot until each lumpy bill lands.
    // Matches the Gaspard row of the Childcare tab's breakdown.
    const gaspardChildcareNet = gaspardCareNet + gaspardHolidayNet
        + (eff.gaspardInNursery ? 0 : childcare.termClubMonthNet);
    // The legacy combined 'childcare' link: both children in one line.
    const childcareTotalNet = ellisNurseryNet + gaspardChildcareNet;

    return {
        year, monthIdx, monthLabel, daysInMonth, weekdayCounts,
        effective: eff,
        monthlyDaily, monthAdhocs,
        monthly: { gross, tfSaving, parentOOP },
        ellisInvoiced, gaspardInvoiced, totalInvoiced,
        ellisTFC:   ellisNurseryNet,
        gaspardTFC: gaspardNurseryNet,
        totalTFC:   totalInvoiced   - tfSaving,
        ellisNurseryNet,
        gaspardCareNet,
        gaspardHolidayNet,
        gaspardTermClubNet,
        gaspardChildcareNet,
        childcareTotalNet,
        tfc: {
            ellisFactor:       eEffMult,
            gaspardFactor:     gEffMult,
            ellisSaving:       cap.ellisSaving,
            gaspardSaving:     cap.gaspardSaving,
            ellisUsedBefore:   cap.ellisUsedBefore,
            gaspardUsedBefore: cap.gaspardUsedBefore,
            ellisCapped:       eff.taxFree && cap.ellisSaving   < ellisInvoiced   * 0.20 - 1e-6,
            gaspardCapped:     eff.taxFree && cap.gaspardSaving < gaspardInvoiced * 0.20 - 1e-6,
            quarterlyCap:      TFC_QUARTERLY_CAP,
            ellisPeriodLabel:   cap.ellisPeriodLabel,
            gaspardPeriodLabel: cap.gaspardPeriodLabel,
        },
    };
}

// Substitute effective_value with the auto-computed childcare figure for any
// item whose `childcare_link` targets a computed value, unless that item has an
// explicit one-off override pinned to the displayed month. Used by the budget
// tab to keep linked items in sync with the Nursery calculator without a button
// press. `nets` maps link values to figures: `ellis_nursery` and
// `gaspard_childcare` (one line per child, each funded from its own pot) plus
// the legacy keys (`childcare`, the old per-component Gaspard links) for
// historical items.
export function applyChildcareLinks(items, nets, currentMonthName) {
    if (!nets) return items;
    return items.map(item => {
        const target = item.childcare_link;
        if (!target) return item;
        const value = nets[target];
        if (value == null) return item;
        const overriddenForMonth = item.is_one_off === true
            && item.effective_from_month_name === currentMonthName;
        if (overriddenForMonth) return item;
        return { ...item, effective_value: value };
    });
}
