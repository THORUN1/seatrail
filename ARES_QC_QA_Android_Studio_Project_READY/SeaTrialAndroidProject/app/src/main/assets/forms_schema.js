/*
 * Sea Trial Records — 10 Form Şeması
 * Kaynak: Sea_Trial_Records_Mobil_Uyumlu.xlsx (birebir referans değerleri, başlıklar, formüller ve açıklamalar)
 */

window.SEA_TRIAL_SCHEMA = {
  commonFields: [
    { key: "Project ID", label: "Project ID", tr: "Proje No", type: "text" },
    { key: "Class", label: "Class", tr: "Klas Kuruluşu", type: "text" },
    { key: "Flag", label: "Flag", tr: "Bayrak", type: "text" },
    { key: "Date", label: "Date", tr: "Tarih", type: "date" },
    { key: "Vessel Name", label: "Vessel Name", tr: "Gemi Adı", type: "text" },
    { key: "Register No", label: "Register No", tr: "Sicil No", type: "text" },
    { key: "IMO No", label: "IMO No", tr: "IMO No", type: "text" },
    { key: "Location", label: "Location", tr: "Konum / Deniz Alanı", type: "text" }
  ],

  shipDataFields: [
    { key: "Fwd Draught", label: "Fwd Draught", tr: "Baş Draft (m)", type: "decimal" },
    { key: "Aft Draught", label: "Aft Draught", tr: "Kıç Draft (m)", type: "decimal" },
    { key: "Fuel Oil Tanks (%)", label: "Fuel Oil Tanks (%)", tr: "Yakıt Tankı (%)", type: "decimal" },
    { key: "Fresh Water Tank(s) (%)", label: "Fresh Water Tank(s) (%)", tr: "Tatlı Su Tankı (%)", type: "decimal" },
    { key: "Black Water Tank(s) (%)", label: "Black Water Tank(s) (%)", tr: "Pis Su Tankı (%)", type: "decimal" },
    { key: "Other (%)", label: "Other (%)", tr: "Diğer (%)", type: "decimal" },
    { key: "Loading Condition", label: "Loading Condition", tr: "Yükleme Durumu", type: "text" },
    { key: "Passengers", label: "Passengers", tr: "Yolcu / Personel", type: "number" }
  ],

  envDataFields: [
    { key: "Air Temperature (°C)", label: "Air Temperature (⁰C)", tr: "Hava Sıcaklığı (°C)", type: "decimal" },
    { key: "Sea Water Temperature (°C)", label: "Sea Water Temperature (⁰C)", tr: "Deniz Suyu Sıcaklığı (°C)", type: "decimal" },
    { key: "Sea Water Density (t/m3)", label: "Sea Water Density (t/m3)", tr: "Deniz Suyu Yoğunluğu (t/m³)", type: "decimal" },
    { key: "Water Depth (m)", label: "Water Depth (m)", tr: "Su Derinliği (m)", type: "decimal" },
    { key: "True Wind Speed TWS (kn)", label: "True Wind Speed TWS (kn)", tr: "Gerçek Rüzgar Hızı", type: "decimal" },
    { key: "True Wind Direction TWD (°T)", label: "True Wind Direction TWD (⁰T)", tr: "Gerçek Rüzgar Yönü", type: "decimal" },
    { key: "True Wind Angle TWA (°)", label: "True Wind Angle TWA (⁰)", tr: "Gerçek Rüzgar Açısı", type: "decimal" },
    { key: "Apparent Wind Speed AWS (kn)", label: "Apparent Wind Speed AWS (kn)", tr: "Zahiri Rüzgar Hızı", type: "decimal" },
    { key: "Apparent Wind Angle AWA (°)", label: "Apparent Wind Angle AWA (⁰)", tr: "Zahiri Rüzgar Açısı", type: "decimal" }
  ],

  standardWeatherNote:
    "Maximum weather/sea condition: Sea State 1, Beaufort 2, Water Depth > 20 m.\nEach engine speed will run for at least 60 seconds.\n\n(Maks. hava/deniz koşulu: Deniz Durumu 1, Beaufort 2, Su Derinliği > 20 m. Her motor devri en az 60 saniye çalıştırılır.)",

  forms: [
    {
      id: "PERFORMANCE TRIAL",
      no: 1,
      title: "PERFORMANCE TRIAL",
      trTitle: "Performans Denemesi",
      desc: "Motor devri, sürat, yakıt tüketimi ve performans kayıtları",
      hasCommon: true,
      hasConditions: true,
      defaultRpms: ["Idle", "1000", "1500", "2000", "2500", "3000", "3500", "4000", "4500", "5000", "5500", "6000", "Full Speed", ""]
    },
    {
      id: "RANGE CALCULATION",
      no: 2,
      title: "RANGE CALCULATION",
      trTitle: "Menzil Hesabı",
      desc: "Servis sürati ve menzil hesaplaması",
      hasCommon: true,
      hasConditions: true,
      defaultFuelCapacity: "300"
    },
    {
      id: "ASTERN TRIAL",
      no: 3,
      title: "ASTERN TRIAL",
      trTitle: "Tornistan Denemesi",
      desc: "Tornistan denemesi kayıtları",
      hasCommon: true,
      hasConditions: true,
      defaultRpms: ["Idle", "1000", "1500", "2000"]
    },
    {
      id: "TOP SPEED",
      no: 4,
      title: "TOP SPEED",
      trTitle: "Azami Sürat Denemesi",
      desc: "Azami sürat denemesi kayıtları",
      hasCommon: true,
      hasConditions: true,
      runLabels: ["1st Run", "2nd Run", "3rd Run", "4th Run"]
    },
    {
      id: "STOPPING TRIAL",
      no: 5,
      title: "STOPPING TRIAL",
      trTitle: "Durdurma Denemesi",
      desc: "Durdurma denemesi kayıtları",
      hasCommon: true,
      hasConditions: true,
      manoeuvreNote: "Control console defined manoeuvre is full ahead to full astern.",
      diagram: "images/image1.png",
      diagramCaption: "Stopping Time & Stopping Distance şeması (orijinal Excel diyagramı)"
    },
    {
      id: "TURNING CIRCLE",
      no: 6,
      title: "TURNING CIRCLE",
      trTitle: "Dönüş Dairesi Denemesi",
      desc: "Dönüş dairesi denemesi kayıtları",
      hasCommon: true,
      hasConditions: true,
      note:
        "* İlk test hızı 0,75 x top speed olmalı.\n\nGeminin davranışına göre, test hızı kademeli şekilde artırılarak güvenli test hızı bulunur ve test icra edilir.",
      diagram: "images/image2.jpeg",
      diagramCaption: "Turning Circle: to port / to starboard (A: Way ahead, B: Tactical diameter, C: Turning circle diameter)"
    },
    {
      id: "ACCELERATION",
      no: 7,
      title: "ACCELERATION",
      trTitle: "Hızlanma Denemesi",
      desc: "Hızlanma denemesi kayıtları",
      hasCommon: true,
      hasConditions: true,
      defaultSpeeds: ["3.5", "5", "10", "15", "20", "23", "24", "25", "30", "35", "40", "45", "50", "55", ""],
      footerNote:
        "The acceleration test shall commence from 10% of each vessel’s maximum speed, assuming the throttle lever is at the zero position. The test shall then be conducted by updating the reference speed values in accordance with the vessel’s specific speed range. The speed values provided in the table have been selected based on a representative high-speed craft."
    },
    {
      id: "Z-MANEUVER",
      no: 8,
      title: "Z-MANEUVER",
      trTitle: "Z-Manevrası (Zig-Zag)",
      desc: "Z-manevrası ve overshoot kayıtları",
      hasCommon: true,
      hasConditions: true,
      diagram: "images/image4.png",
      diagramCaption: "Z-Maneuver (P / STB) referans şeması",
      note:
        "* Z-manevrası (Zig-Zag Maneuver), bir geminin dümen komutuna verdiği yön değiştirme ve rota kontrol tepkisini değerlendirmek için yapılan standart bir seyir tecrübesidir.\n\n" +
        "* Başlangıç rotası → belirli dümen açısı → gemi belirli rota sapmasına ulaşır → dümen ters tarafa alınır → belirli karşı rota sapmasına ulaşır → tekrar ters dümen → Z şeklinde bir hareket\n\n" +
        "* Z-manevrası yalnızca \"dümeni 10° basıp sonra diğer tarafa basmak\" değildir. Asıl amaç, geminin dümen komutuna ne kadar hızlı cevap verdiğini ve verilen dümen komutundan sonra ne kadar rota değişikliği yaptığını ölçmektir.\n\n" +
        "* Testin temel mantığı (ör. 10°/10° Z-manevrası):\n" +
        "1. Gemi belirli bir başlangıç rotasında sabit hızla ilerler.\n" +
        "2. Dümen 10° iskele tarafına basılır.\n" +
        "3. Gemi rotası 10° iskele yönünde değiştiğinde dümen 10° sancak tarafına alınır.\n" +
        "4. Gemi bu kez karşı yönde 10° rota değişikliğine ulaştığında dümen tekrar 10° iskeleye alınır.\n" +
        "5. Bu işlem birkaç çevrim devam ettirilir.\n\n" +
        "* Overshoot angle – maksimum rota sapması:\n" +
        "Örneğin ilk dümen komutu 10°, hedef rota değişimi 10° iken dümen ters çevrildiğinde gemi 13° dönmeye devam ediyorsa yaklaşık 3°'lik fazladan dönüş overshoot angle olarak değerlendirilir.\n\n" +
        "Test hızı: %85 MCR ve top speed olmalı.\n" +
        "İnsansız teknelerde: Steering limitine göre test icra edilmeli.\n\n" +
        "Kabul Kriteri (IMO):\n" +
        "First overshoot:\n" +
        "- L/V < 10 s: maksimum 10°\n" +
        "- 10 ≤ L/V < 30 s: maksimum 5 + 0.5(L/V)°\n" +
        "- L/V ≥ 30 s: maksimum 20°\n" +
        "Second overshoot:\n" +
        "- L/V < 10 s: maksimum 25°\n" +
        "- 10 ≤ L/V < 30 s: maksimum 17.5 + 0.75(L/V)°\n" +
        "- L/V ≥ 30 s: maksimum 40°\n" +
        "Burada: L = ship length (m), V = test speed (m/s)",
      portRows: [
        { cmd: "0", cog: "0", time: "0" },
        { cmd: "10 to Port", cog: "10", time: "" },
        { cmd: "10 to STB", cog: "350", time: "" },
        { cmd: "10 to Port", cog: "10", time: "" },
        { cmd: "10 to STB", cog: "350", time: "" }
      ],
      stbRows: [
        { cmd: "0", cog: "0", time: "0" },
        { cmd: "10 to STB", cog: "10", time: "" },
        { cmd: "10 to Port", cog: "350", time: "" },
        { cmd: "10 to STB", cog: "10", time: "" },
        { cmd: "10 to Port", cog: "350", time: "" }
      ]
    },
    {
      id: "SPIRAL MANEUVER",
      no: 9,
      title: "SPIRAL MANEUVER",
      trTitle: "Spiral Manevra",
      desc: "Spiral manevra ve yaw rate kayıtları",
      hasCommon: true,
      hasConditions: true,
      diagram: "images/image5.png",
      diagramCaption: "Spiral Maneuver (i / s yaw rate) referans şeması",
      note:
        "* Gemilerde spiral manoeuvre (spiral test), geminin dümen açısı ile steady-state turning response arasındaki ilişkiyi belirlemek için yapılır. Z-manevrasından farklı olarak burada amaç, kısa süreli tepkiyi değil, geminin kararlı dönüş davranışını ortaya koymaktır.\n\n" +
        "* Yaw rate (dönüş hızı / baş-kıç sapma hızı), geminin dikey ekseni (yaw ekseni) etrafında başını ne kadar hızlı çevirdiğini gösteren değerdir.\n" +
        "Sancak değeri \"+\", iskele değeri \"-\" olarak gösterilir.\n\n" +
        "* Temel prensip: Gemi belirli bir sabit hızda düz rotada ilerlerken dümen küçük adımlarla bir tarafa verilir ve her dümen açısında geminin kararlı yaw rate'i ölçülür (0° → +5° → +10° → +15° → +20° → +25°).\n\n" +
        "* Spiral testte hızın mümkün olduğunca sabit tutulması gerekir.\n" +
        "* Test hızı, %85 MCR ve top speed olmalı.\n" +
        "* İnsansız teknelerde, Steering limitine göre test icra edilmeli.",
      defaultRows: [
        { cmd: "25 STB", time: "5" },
        { cmd: "20 STB", time: "5" },
        { cmd: "15 STB", time: "5" },
        { cmd: "10 STB", time: "5" },
        { cmd: "5 STB", time: "5" },
        { cmd: "0", time: "5" },
        { cmd: "5 Port", time: "5" },
        { cmd: "10 Port", time: "5" },
        { cmd: "15 Port", time: "5" },
        { cmd: "20 Port", time: "5" },
        { cmd: "25 Port", time: "5" },
        { cmd: "0", time: "5" },
        { cmd: "5 STB", time: "5" },
        { cmd: "10 STB", time: "5" },
        { cmd: "15 STB", time: "5" },
        { cmd: "20 STB", time: "5" }
      ]
    },
    {
      id: "USV STEERING LIMIT",
      no: 10,
      title: "USV STEERING LIMIT",
      trTitle: "USV Dümen Limit Matrisi",
      desc: "Sürat ve dümen açısı limit matrisi",
      hasCommon: true,
      hasConditions: false,
      speeds: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50],
      angles: [-30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30],
      defaultMatrix: {
        "5":  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        "10": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        "15": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        "20": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        "25": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        "30": [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        "35": [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        "40": [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0],
        "45": [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0],
        "50": [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0]
      }
    }
  ]
};
