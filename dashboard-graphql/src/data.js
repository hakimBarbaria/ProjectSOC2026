export const patients = [
  {
    id: "P001", nom: "Ben Ali", prenom: "Sami", age: 67,
    service: "Cardiologie", pathologie: "Insuffisance cardiaque", niveauRisque: "HIGH",
    vitals: [
      { date: "2026-11-21T08:00:00Z", frequenceCardiaque: 112, spo2: 93, temperature: 37.2, tensionSys: 150, tensionDia: 95 },
      { date: "2026-11-21T09:00:00Z", frequenceCardiaque: 128, spo2: 91, temperature: 37.4, tensionSys: 158, tensionDia: 98 }
    ],
    alertes: [
      { id: "A1", type: "TACHYCARDIE", gravite: "HIGH", message: "FC > 120 bpm", date: "2026-11-21T09:00:00Z" }
    ],
    traitement: { medicament: "Bisoprolol", posologie: "5mg / jour", debut: "2026-01-10" },
    soins: [
      { date: "2026-03-02", type: "Consultation", medecin: "Dr. Trabelsi", notes: "Suivi trimestriel" },
      { date: "2026-08-14", type: "ECG", medecin: "Dr. Trabelsi", notes: "Rythme irrégulier" },
      { date: "2026-10-30", type: "Consultation", medecin: "Dr. Gharbi", notes: "Ajustement traitement" }
    ]
  },
  {
    id: "P002", nom: "Gharbi", prenom: "Leila", age: 45,
    service: "Pneumologie", pathologie: "Asthme", niveauRisque: "LOW",
    vitals: [
      { date: "2026-11-21T08:30:00Z", frequenceCardiaque: 78, spo2: 98, temperature: 36.8, tensionSys: 120, tensionDia: 80 }
    ],
    alertes: [],
    traitement: { medicament: "Ventoline", posologie: "2 bouffées si besoin", debut: "2025-05-20" },
    soins: [
      { date: "2026-06-11", type: "Consultation", medecin: "Dr. Mejri", notes: "Contrôle annuel" }
    ]
  },
  {
    id: "P003", nom: "Trabelsi", prenom: "Karim", age: 72,
    service: "Cardiologie", pathologie: "Infarctus du myocarde", niveauRisque: "CRITICAL",
    vitals: [
      { date: "2026-11-21T09:10:00Z", frequenceCardiaque: 145, spo2: 88, temperature: 37.9, tensionSys: 95, tensionDia: 60 }
    ],
    alertes: [
      { id: "A2", type: "SPO2_BAS", gravite: "CRITICAL", message: "SpO2 < 90%", date: "2026-11-21T09:10:00Z" },
      { id: "A3", type: "TACHYCARDIE", gravite: "CRITICAL", message: "FC > 140 bpm", date: "2026-11-21T09:10:00Z" }
    ],
    traitement: { medicament: "Aspirine", posologie: "100mg / jour", debut: "2026-11-01" },
    soins: [
      { date: "2026-11-01", type: "Hospitalisation", medecin: "Dr. Trabelsi", notes: "Post-infarctus" },
      { date: "2026-11-15", type: "Echographie", medecin: "Dr. Mejri", notes: "FEVG 40%" }
    ]
  },
  {
    id: "P004", nom: "Mejri", prenom: "Nadia", age: 58,
    service: "Diabétologie", pathologie: "Diabète type 2", niveauRisque: "MEDIUM",
    vitals: [
      { date: "2026-11-21T07:45:00Z", frequenceCardiaque: 82, spo2: 97, temperature: 36.9, tensionSys: 135, tensionDia: 85 }
    ],
    alertes: [],
    traitement: { medicament: "Metformine", posologie: "850mg x2 / jour", debut: "2024-02-12" },
    soins: [
      { date: "2026-09-05", type: "Bilan HbA1c", medecin: "Dr. Gharbi", notes: "HbA1c 7.4%" }
    ]
  }
];