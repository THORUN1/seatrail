# ARES QC/QA — FAT form requirements

This file records the FAT forms supplied by the user. It is a specification/reference for implementation; these FAT forms are not yet wired into the running app UI.

## FAT 01 — Tekne Boy ve Genişlik Ölçümü
- Procedure: fore/aft and port/starboard points are projected to the ground using a plumb bob, marked, and measured with a tape measure.
- Table: Measurement Name / Design Value (m) / Measured Value (m)
- Rows: Tekne Tam Boy (LOA), Tekne Tam Genişlik (B).

## FAT 02 — Epocast Uygulama Formu
Project No. / Job Description.
Control steps with Accept/Reject and Comments:
1. Layn Kontrolü (Line Control)
2. Epocast36 product certificate; expiry date
3. Operator certificate
4. Calibration certificates of equipment
5. Epocast strength calculations and application
6. Foundation temperature during application (°C)
7. Epocast temperature during application (°C)
8. Weather during application: temperature (°C), relative humidity (%)
9. Mixing time: duration and mixer RPM
10. Barcoll hardness after 48 hours: hardness value
11. Applied Epocast dimensions: Height, Width, Length; Design and Measured values.

## FAT 03 — Tekne Ağırlık Ölçümü
Three independent measurements, each with 3 editable loadcell rows and columns:
- Loadcell distance from stern
- Starboard
- Port
- Total
Each section has a total row. Procedure descriptions retained as supplied:
1. Ensure all loadcells are unloaded, zero them, and weigh.
2. Lift the boat off the loadcells, ensure all loadcells are unloaded, zero, and repeat.
3. Cross-swap loadcells (port bow with starboard stern; starboard bow with port stern) and repeat.
Final Vessel Weight field.

## FAT 04 — Su Jeti Alarm Listesi
Groups and alarms:
- Steering System: Steering Loss Signal — Port and Starboard; audible or visual alarm.
- Hydraulic Lubrication: Hydraulic Oil Pressure — low pressure alarm, Port and Starboard.
- Hydraulic Oil Tank Level — low oil level alarm, Port and Starboard.
- Hydraulic Oil Temperature — high oil temperature alarm, Port and Starboard.
Each side has its own result control. General comments field.

## FAT 05 — Hidrolik Sistem Flushing Kontrol Formu
### Pressure Test
Editable rows: Line, Operating Pressure (bar), Test Date, Applied Pressure (bar), Result, Comments.
### Flushing Control
Oil temperature, contamination level, oil cleanliness/particle level, flushing duration; measured value, acceptance criteria, result, comments. Also include flushing start date, end date, and inspection date. Do not hard-code contamination acceptance criteria; leave user-editable.

## FAT 06 — Tank Test Procedure
Six control steps based on supplied image:
1. Check the tank position.
2. Check the tank's main dimensions.
3. Check the tank fittings.
4. Check the tapping/connection and support arrangement (preserve original image wording when available).
5. Check that the tank is filled with water to the level specified in the test plan and that no air remains inside.
6. Check the tank surface for deformation/leakage after the test.
Each step: Accept/Reject and Comments.

## FAT 07 — Karina Ekipmanları Sızdırmazlık Kontrolü
Project No. / Job Description. Editable equipment table. User must be able to add, edit, renumber, and delete rows; equipment name and quantity are editable. Include result and date per row. The supplied image showed Zinc Block and Interceptor as example entries, not fixed rows.
Procedure:
1. Install sealing material completely.
2. Cover the area to be sealed externally with vacuum nylon.
3. Apply vacuum between -0.3 and -0.5 bar.
4. Check for leakage from inside the vacuumed area using an ultrasonic leak detection device.
Include comments.

## Navigation / project structure
- App name: ARES QC/QA.
- Landing screen title: ARES SHIPYARD / QC/QA TEST FORMS.
- First-level test stages: FAT, HAT, SAT.
- Stage subtitles: FACTORY TEST, HARBOUR TEST, SEA TRIAL TEST.
- Multiple projects; each project owns separate FAT/HAT/SAT records, photos, and PDF exports.
- Existing 10 Sea Trial forms stay under SAT.
- HAT is a separate stage, ready for forms to be added.
- Project cards: project name/number/vessel, stage completion status, create project action.
