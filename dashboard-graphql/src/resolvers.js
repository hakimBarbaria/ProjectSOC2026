import { patients } from "./data.js";

export const resolvers = {
  Query: {
    patient: (_, { id }) => patients.find((p) => p.id === id) ?? null,

    patients: (_, { filter }) => {
      if (!filter) return patients;
      const { service, pathologie, niveauRisque } = filter;
      return patients.filter(
        (p) =>
          (!service || p.service.toLowerCase() === service.toLowerCase()) &&
          (!pathologie || p.pathologie.toLowerCase().includes(pathologie.toLowerCase())) &&
          (!niveauRisque || p.niveauRisque === niveauRisque)
      );
    },

    services: () => [...new Set(patients.map((p) => p.service))]
  },

  Mutation: {
    ajouterAlerte: (_, { patientId, type, gravite, message }) => {
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) throw new Error(`Patient ${patientId} introuvable`);
      const alerte = {
        id: `A${Date.now()}`,
        type,
        gravite,
        message,
        date: new Date().toISOString()
      };
      patient.alertes.push(alerte);
      return alerte;
    }
  },
  Patient: {
    vitals: (p, { last }) => p.vitals.slice(-last).reverse(),
    alertes: (p, { last }) => p.alertes.slice(-last).reverse(),
    traitementEnCours: (p) => p.traitement ?? null,
    historiqueSoins: (p, { from, to, limit }) => {
      let soins = p.soins.filter((s) => (!from || s.date >= from) && (!to || s.date <= to));
      soins = soins.sort((a, b) => b.date.localeCompare(a.date));
      return limit ? soins.slice(0, limit) : soins;
    }
  }
};