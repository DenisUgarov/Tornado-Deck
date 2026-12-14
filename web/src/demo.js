// Выдуманный рейс для показа экранов. В приложении всегда помечен словом ДЕМО. Погода и диспетчеры при этом живые.
export default () => { const now = Math.floor(Date.now() / 1000); return {
  params: { time_generated: String(now), units: 'kgs', airac: '' }, aircraft: { icaocode: 'A20N', name: 'A320-251N', reg: 'DEMO' },
  general: { icao_airline: 'DEN', flight_number: '1', initial_altitude: '36000', costindex: '20', route_distance: '672', route: 'SID · маршрут · STAR', sid_ident: 'SID', star_ident: 'STAR' },
  origin: { icao_code: 'LLBG', iata_code: 'TLV', name: 'BEN GURION', elevation: '135', plan_rwy: '26', trans_alt: '10000', pos_lat: '32.0114', pos_long: '34.8867' },
  destination: { icao_code: 'LGAV', iata_code: 'ATH', name: 'VENIZELOS', elevation: '308', plan_rwy: '03L', pos_lat: '37.9364', pos_long: '23.9445' }, alternate: { icao_code: 'LGTS', iata_code: 'SKG', name: 'MAKEDONIA', plan_rwy: '10', elevation: '22', pos_lat: '40.52', pos_long: '22.97' },
  weights: { est_tow: '66400', est_zfw: '58400', est_ldw: '62200', max_tow: '79000', max_tow_struct: '79000', oew: '44300', pax_count: '150' }, fuel: { plan_ramp: '8200', plan_landing: '4000', taxi: '200' },
  times: { est_time_enroute: '6480', est_out: String(now + 2400), est_off: String(now + 3300), est_on: String(now + 9780) } }; };
