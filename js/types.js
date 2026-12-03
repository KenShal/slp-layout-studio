// What kind of space is being planned. Each type brings its own categories, suggested activities with
// typical areas (m²) and heights (m), and the words the guide uses for flow.
const C = (name, color, h) => ({ name, color, h });
export const TYPES = {
  factory: {
    label: 'Factory', unit: 'loads', unitLabel: 'loads / day', example: 'a pump assembly plant',
    cats: [C('Production', '#A9C8F8', 6), C('Assembly', '#C6B9F6', 5), C('Testing', '#D1D1D6', 5), C('Storage', '#F8D3A0', 8), C('Logistics', '#F5E39B', 6), C('Office', '#A9E2D7', 3), C('Utilities', '#F6B3A6', 4), C('Aisle', '#F3EEC0', 0.1), C('Quality', '#B7E4BB', 3.5), C('Amenities', '#E4C0F0', 3), C('Future', '#E5E5EA', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Receiving', 'Logistics', 200], ['Raw material store', 'Storage', 400], ['Machining', 'Production', 600], ['Welding', 'Production', 300], ['Paint shop', 'Production', 400], ['Assembly', 'Assembly', 600], ['Testing', 'Testing', 300], ['Packing', 'Logistics', 250], ['Finished goods store', 'Storage', 500], ['Dispatch', 'Logistics', 250], ['Quality lab', 'Quality', 80], ['Maintenance', 'Utilities', 120], ['Office', 'Office', 200], ['Toilets & changing', 'Amenities', 80], ['Canteen', 'Amenities', 150], ['Compressor room', 'Utilities', 40]],
    sub: [['Workstation', 'Assembly', 12], ['Machine', 'Production', 20], ['Work-in-progress buffer', 'Storage', 15], ['Material rack', 'Storage', 10], ['Tool crib', 'Utilities', 10], ['Inspection point', 'Quality', 8], ['Supervisor desk', 'Office', 6], ['Packing table', 'Logistics', 8], ['Scrap bins', 'Other', 6]],
    pq: ['What do you make? Group items into families that follow the same path.', 'How many of each family per day or month?', 'The sequence of operations for each family.', 'Stores, maintenance, offices, toilets, canteen, utilities…', 'Shifts, takt time, seasonality, growth over 3–5 years.'],
  },
  warehouse: {
    label: 'Warehouse', unit: 'pallets', unitLabel: 'pallets / day', example: 'a distribution centre',
    cats: [C('Inbound', '#F5E39B', 8), C('Storage', '#F8D3A0', 10), C('Picking', '#A9C8F8', 6), C('Packing', '#C6B9F6', 5), C('Outbound', '#F6C59B', 8), C('Returns', '#D1D1D6', 5), C('Office', '#A9E2D7', 3), C('Amenities', '#E4C0F0', 3), C('Utilities', '#F6B3A6', 4), C('Aisle', '#F3EEC0', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Inbound docks', 'Inbound', 300], ['Receiving & check-in', 'Inbound', 200], ['Pallet racking', 'Storage', 1500], ['Shelving / small parts', 'Storage', 500], ['Pick face', 'Picking', 400], ['Packing benches', 'Packing', 250], ['Marshalling', 'Outbound', 300], ['Outbound docks', 'Outbound', 300], ['Returns', 'Returns', 120], ['Battery charging', 'Utilities', 60], ['Office', 'Office', 120], ['Break room', 'Amenities', 80]],
    sub: [['Rack bay', 'Storage', 30], ['Pick station', 'Picking', 10], ['Pack station', 'Packing', 8], ['Dock door', 'Outbound', 25], ['Staging lane', 'Outbound', 30], ['Supervisor desk', 'Office', 6]],
    pq: ['Which product groups do you handle (pallets, cartons, small parts)?', 'Pallets or orders per day, in and out.', 'Path: dock → check-in → store → pick → pack → ship.', 'Charging, returns, office, break room, security.', 'Shifts, peak season, growth.'],
  },
  restaurant: {
    label: 'Restaurant', unit: 'trips', unitLabel: 'trips / day', example: 'a 60-seat restaurant',
    cats: [C('Kitchen', '#F6B3A6', 3), C('Cold & dry store', '#A9C8F8', 3), C('Dining', '#F8D3A0', 3.2), C('Bar', '#C6B9F6', 3.2), C('Service', '#F5E39B', 3), C('Washing', '#A9E2D7', 3), C('Staff', '#E4C0F0', 2.8), C('Toilets', '#D1D1D6', 2.8), C('Office', '#B7E4BB', 2.8), C('Waste', '#C9B79C', 2.5), C('Circulation', '#F3EEC0', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Delivery door', 'Service', 8], ['Dry store', 'Cold & dry store', 10], ['Cold room', 'Cold & dry store', 10], ['Prep kitchen', 'Kitchen', 25], ['Cooking line', 'Kitchen', 30], ['Pass', 'Service', 6], ['Dish wash', 'Washing', 15], ['Service station', 'Service', 6], ['Dining room', 'Dining', 120], ['Bar', 'Bar', 30], ['Guest toilets', 'Toilets', 15], ['Staff room', 'Staff', 10], ['Office', 'Office', 8], ['Bins & waste', 'Waste', 6], ['Entrance & host', 'Service', 10]],
    sub: [['Grill', 'Kitchen', 3], ['Fryers', 'Kitchen', 2], ['Range', 'Kitchen', 3], ['Plating shelf', 'Service', 2], ['Prep bench', 'Kitchen', 3], ['Two-top table', 'Dining', 3], ['Four-top table', 'Dining', 5], ['Booth', 'Dining', 6], ['Waiter station', 'Service', 2]],
    pq: ['Menu style: à la carte, set menu, takeaway, café…', 'Covers per day and at the busiest hour.', 'The path food takes: delivery → store → prep → cook → pass → table → wash.', 'Toilets, staff room, office, bins, deliveries.', 'Opening hours, peak times, seasonal changes.'],
  },
  retail: {
    label: 'Shop', unit: 'customers', unitLabel: 'customers / day', example: 'a neighbourhood grocery',
    cats: [C('Sales floor', '#A9C8F8', 4), C('Display', '#C6B9F6', 2), C('Checkout', '#F5E39B', 3), C('Stockroom', '#F8D3A0', 4), C('Fitting', '#E4C0F0', 2.8), C('Entrance', '#B7E4BB', 4), C('Office', '#A9E2D7', 2.8), C('Staff', '#D1D1D6', 2.8), C('Waste', '#C9B79C', 2.5), C('Circulation', '#F3EEC0', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Entrance', 'Entrance', 15], ['Promotions', 'Display', 20], ['Fresh produce', 'Sales floor', 60], ['Bakery', 'Sales floor', 30], ['Grocery aisles', 'Sales floor', 150], ['Chilled & frozen', 'Sales floor', 60], ['Checkouts', 'Checkout', 30], ['Goods-in', 'Stockroom', 25], ['Stockroom', 'Stockroom', 80], ['Office', 'Office', 10], ['Staff room', 'Staff', 12], ['Waste & recycling', 'Waste', 8]],
    sub: [['Gondola shelf', 'Display', 4], ['End cap', 'Display', 2], ['Display table', 'Display', 3], ['Fridge', 'Sales floor', 3], ['Till', 'Checkout', 3], ['Fitting room', 'Fitting', 2]],
    pq: ['What do you sell? Group products by department.', 'Customers per day and at the busiest hour; deliveries per week.', 'The customer path from entrance to checkout; the stock path from goods-in to shelf.', 'Stockroom, office, staff room, toilets, waste.', 'Opening hours, seasons, planned growth.'],
  },
  office: {
    label: 'Office', unit: 'visits', unitLabel: 'visits / day', example: 'a 40-person office',
    cats: [C('Workspace', '#A9C8F8', 3), C('Meeting', '#C6B9F6', 3), C('Focus', '#B7E4BB', 3), C('Social', '#F8D3A0', 3), C('Reception', '#F5E39B', 3), C('Support', '#D1D1D6', 3), C('Storage', '#F6C59B', 3), C('Toilets', '#E4C0F0', 3), C('Utilities', '#F6B3A6', 3), C('Circulation', '#F3EEC0', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Reception', 'Reception', 20], ['Waiting', 'Reception', 15], ['Open workspace', 'Workspace', 200], ['Focus rooms', 'Focus', 30], ['Meeting rooms', 'Meeting', 60], ['Board room', 'Meeting', 40], ['Kitchenette', 'Social', 25], ['Lounge', 'Social', 40], ['Print & copy', 'Support', 8], ['Storage', 'Storage', 15], ['Server room', 'Utilities', 10], ['Toilets', 'Toilets', 25]],
    sub: [['Desk', 'Workspace', 6], ['Team table', 'Workspace', 12], ['Phone booth', 'Focus', 2], ['Lockers', 'Storage', 3], ['Huddle space', 'Meeting', 10]],
    pq: ['Which teams work here and what do they do?', 'Headcount now and in three years; how many on site per day.', 'How people move: arrival → desk → meetings → kitchen.', 'Reception, kitchen, toilets, storage, IT room.', 'Working hours, hybrid days, growth.'],
  },
  clinic: {
    label: 'Clinic', unit: 'patients', unitLabel: 'patients / day', example: 'a small outpatient clinic',
    cats: [C('Reception', '#F5E39B', 3), C('Waiting', '#F8D3A0', 3), C('Consult', '#A9C8F8', 3), C('Treatment', '#C6B9F6', 3), C('Diagnostics', '#B7E4BB', 3), C('Pharmacy', '#A9E2D7', 3), C('Clean utility', '#D1D1D6', 3), C('Dirty utility', '#C9B79C', 3), C('Staff', '#E4C0F0', 3), C('Toilets', '#F6B3A6', 3), C('Circulation', '#F3EEC0', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Entrance', 'Reception', 12], ['Reception', 'Reception', 15], ['Waiting room', 'Waiting', 40], ['Triage', 'Treatment', 12], ['Consult rooms', 'Consult', 48], ['Treatment area', 'Treatment', 40], ['Lab / samples', 'Diagnostics', 15], ['Pharmacy', 'Pharmacy', 15], ['Clean utility', 'Clean utility', 8], ['Dirty utility', 'Dirty utility', 8], ['Staff room', 'Staff', 15], ['Toilets', 'Toilets', 12]],
    sub: [['Bed bay', 'Treatment', 9], ['Desk & couch', 'Consult', 12], ['Nurse station', 'Staff', 8], ['Supplies', 'Clean utility', 4]],
    pq: ['Which services do you offer?', 'Patients per day and at the busiest hour.', 'The patient path: arrival → reception → waiting → triage → consult → exit.', 'Clean and dirty utility, staff areas, storage, toilets.', 'Opening hours, peak times, growth.'],
  },
  other: {
    label: 'Other', unit: 'trips', unitLabel: 'trips / day', example: 'any space',
    cats: [C('Main activity', '#A9C8F8', 3), C('Support', '#C6B9F6', 3), C('Storage', '#F8D3A0', 3), C('People', '#E4C0F0', 3), C('Service', '#F5E39B', 3), C('Utilities', '#F6B3A6', 3), C('Circulation', '#F3EEC0', 0.1), C('Outdoor', '#B7E4BB', 0.1), C('Other', '#D6DBE1', 3)],
    site: [['Entrance', 'Service', 10], ['Main area', 'Main activity', 100], ['Storage', 'Storage', 20], ['Office', 'Support', 10], ['Toilets', 'People', 10], ['Utility room', 'Utilities', 6]],
    sub: [['Workstation', 'Main activity', 6], ['Shelf', 'Storage', 2], ['Table', 'People', 4]],
    pq: ['What happens here?', 'How much of it, per day?', 'The path people or things take through the space.', 'What supports the main activity?', 'Hours, peaks and growth.'],
  },
};
export const TYPE_IDS = Object.keys(TYPES);
export const typeOf = id => TYPES[id] || TYPES.factory;
// typical ceiling or stack height for a category name, used by the 3D view when a box has no height of its own
const ALLH = {}; for (const t of Object.values(TYPES)) for (const c of t.cats) if (!(c.name in ALLH)) ALLH[c.name] = c.h;
export const catHeight = name => ALLH[name] ?? 3;
// best guess at a category for a free-typed activity name, from the type's own suggestions
export function guessTypeCat(type, name, fallback) {
  const t = typeOf(type), n = String(name || '').toLowerCase();
  for (const [q, cat] of [...t.site, ...t.sub]) if (n && (n.includes(q.toLowerCase()) || q.toLowerCase().includes(n))) return cat;
  return fallback(name);
}
