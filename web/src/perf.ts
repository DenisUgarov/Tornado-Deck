// Связывает приложение с моделью A320-251N из FlyByWire (GPL-3.0). Сами таблицы не изменены: vendor/fbw.
import { A320251NTakeoffPerformanceCalculator } from '../../vendor/fbw/a32nx_takeoff';
import { A320251NLandingCalculator as Landing } from '../../vendor/fbw/a32nx_landing';
import { LandingFlapsConfig as F, LandingRunwayConditions as R } from '../../vendor/fbw/landing';
export { RunwayCondition, TakeoffAntiIceSetting } from '../../vendor/fbw/takeoff';
const calc = new A320251NTakeoffPerformanceCalculator();
export function takeoff(i: any) {
  const a = [i.tow, i.forwardCg, i.conf, i.tora, i.slope, i.lineup, i.wind, i.elev, i.qnh, i.oat, i.antiIce, i.packs, i.toga, i.cond, i.cg] as const;
  const r: any = i.conf
    ? calc.calculateTakeoffPerformance(...(a as unknown as Parameters<typeof calc.calculateTakeoffPerformance>))
    : calc.calculateTakeoffPerformanceOptConf(i.tow, i.forwardCg, i.tora, i.slope, i.lineup, i.wind, i.elev, i.qnh, i.oat, i.antiIce, i.packs, i.toga, i.cond, i.cg);
  return { error: r.error, conf: r.inputs.conf, flex: r.flex, v1: r.v1, vr: r.vR, v2: r.v2, mtow: r.mtow, trim: r.stabTrim, limit: r.params.flexLimitingFactor ?? r.oatLimitingFactor };
}
export const crosswindLimit = (c: any, oat: number) => calc.getCrosswindLimit(c, oat);

/** Состояние полосы -> эффективность торможения по таблице ICAO GRF (RCAM): вода и слякоть глубже 3 мм = 2, снег = 3, укатанный снег = 4 при -15 и холоднее. */
export const braking = (c: string, oat: number) => c === 'Dry' ? R.Dry : c === 'Wet' ? R.Good : /Water|Slush/.test(c) ? R.MediumPoor : /Compacted/.test(c) && oat <= -15 ? R.GoodMedium : R.Medium;
const ldg = new Landing();
/** Дистанции A320-251N в метрах с запасом 15%, без реверса. Сдвиг на 1 кг обходит скачок таблицы VLS в исходнике при массе, кратной 5 т. */
export function landingA20N(i: any) {
  const d = ldg.calculateLandingDistances(i.kg % 5000 ? i.kg : i.kg + 1, i.full ? F.Full : F.Conf3, braking(i.cond, i.oat), i.vapp, i.hw < 0 ? 180 : 0, Math.abs(i.hw), 0, false, i.elev, i.oat, i.slope, false, i.qnh, false);
  return { max: d.maxAutobrakeDist, med: d.mediumAutobrakeDist, low: d.lowAutobrakeDist };
}
