export type SymptomCategory = {
  id: string;
  label: string;
  symptoms: string[];
};

export type SymptomScenario = {
  id: string;
  label: string;
  description: string;
  symptoms: string[];
};

export const symptomCategoriesFr: SymptomCategory[] = [
  {
    id: 'general',
    label: 'General',
    symptoms: [
      'Fievre',
      'Frissons',
      'Fatigue intense',
      'Asthenie',
      'Sueurs nocturnes',
      'Perte d appetit',
      'Perte de poids',
      'Douleurs diffuses',
      'Malaise general',
      'Deshydratation',
      'Somnolence',
      'Insomnie',
    ],
  },
  {
    id: 'respiratoire',
    label: 'Respiratoire',
    symptoms: [
      'Toux seche',
      'Toux grasse',
      'Dyspnee',
      'Essoufflement a l effort',
      'Respiration sifflante',
      'Douleur thoracique ventilatoire',
      'Expectoration',
      'Hemoptysie',
      'Congestion thoracique',
      'Oppression thoracique',
      'Polypnee',
      'Apnee nocturne',
    ],
  },
  {
    id: 'orl',
    label: 'ORL',
    symptoms: [
      'Mal de gorge',
      'Odynophagie',
      'Rhinorrhee',
      'Nez bouche',
      'Eternuements',
      'Anosmie',
      'Dysgueusie',
      'Otalgie',
      'Acouphenes',
      'Vertiges rotatoires',
      'Epistaxis',
      'Dysphonie',
    ],
  },
  {
    id: 'digestif',
    label: 'Digestif',
    symptoms: [
      'Nausees',
      'Vomissements',
      'Douleur abdominale diffuse',
      'Douleur epigastrique',
      'Brulures gastriques',
      'Diarrhee',
      'Constipation',
      'Ballonnements',
      'Flatulences',
      'Rectorragie',
      'Melena',
      'Ictere',
    ],
  },
  {
    id: 'cardio',
    label: 'Cardio vasculaire',
    symptoms: [
      'Palpitations',
      'Tachycardie',
      'Bradycardie',
      'Douleur thoracique constrictive',
      'Syncope',
      'Lipothymie',
      'Oedeme des membres inferieurs',
      'Claudication intermittente',
      'Hypertension arterielle',
      'Hypotension',
      'Extremites froides',
      'Dyspnee paroxystique nocturne',
    ],
  },
  {
    id: 'neuro',
    label: 'Neurologique',
    symptoms: [
      'Cephalees',
      'Migraine',
      'Photophobie',
      'Paresthesies',
      'Faiblesse d un membre',
      'Trouble de la parole',
      'Trouble de la memoire',
      'Confusion',
      'Tremblements',
      'Convulsions',
      'Ataxie',
      'Raideur de nuque',
    ],
  },
  {
    id: 'dermato',
    label: 'Dermatologie',
    symptoms: [
      'Eruption cutanee',
      'Prurit',
      'Urticaire',
      'Plaques erythemateuses',
      'Vesicules',
      'Pustules',
      'Desquamation',
      'Hyperpigmentation',
      'Depigmentation',
      'Plaie infectee',
      'Abces cutane',
      'Chute de cheveux',
    ],
  },
  {
    id: 'osteo',
    label: 'Musculo squelettique',
    symptoms: [
      'Arthralgies',
      'Myalgies',
      'Lombalgie',
      'Cervicalgie',
      'Gonflement articulaire',
      'Raideur matinale',
      'Douleur du genou',
      'Douleur de la hanche',
      'Crampes musculaires',
      'Faiblesse musculaire',
      'Boiterie',
      'Limitation fonctionnelle',
    ],
  },
  {
    id: 'uro',
    label: 'Uro genital',
    symptoms: [
      'Dysurie',
      'Pollakiurie',
      'Brulures mictionnelles',
      'Hematurie',
      'Incontinence urinaire',
      'Retention urinaire',
      'Douleur pelvienne',
      'Leucorrhee',
      'Metrorragie',
      'Amenorrhee',
      'Douleur testiculaire',
      'Trouble erectile',
    ],
  },
  {
    id: 'ophtalmo',
    label: 'Ophtalmo',
    symptoms: [
      'Vision floue',
      'Baisse d acuite visuelle',
      'Rougeur oculaire',
      'Douleur oculaire',
      'Larmoiement',
      'Secheresse oculaire',
      'Diplopie',
      'Scotome',
      'Corps flottants',
      'Photopsies',
      'Demangeaisons oculaires',
      'Paupieres gonflees',
    ],
  },
  {
    id: 'psychique',
    label: 'Psychique',
    symptoms: [
      'Anxiete',
      'Tristesse persistante',
      'Perte d interet',
      'Irritabilite',
      'Attaques de panique',
      'Idees noires',
      'Troubles du sommeil',
      'Troubles de concentration',
      'Agitation psychomotrice',
      'Ralentissement psychomoteur',
      'Hypervigilance',
      'Isolement social',
    ],
  },
];

export const symptomScenariosFr: SymptomScenario[] = [
  {
    id: 'syndrome-grippal',
    label: 'Syndrome grippal',
    description: 'Tableau viral aigu des voies respiratoires superieures.',
    symptoms: ['Fievre', 'Frissons', 'Toux seche', 'Myalgies', 'Fatigue intense', 'Mal de gorge'],
  },
  {
    id: 'covid-suspect',
    label: 'Suspicion Covid 19',
    description: 'Symptomes respiratoires avec atteinte ORL associee.',
    symptoms: ['Fievre', 'Toux seche', 'Dyspnee', 'Anosmie', 'Dysgueusie', 'Fatigue intense'],
  },
  {
    id: 'infection-orl',
    label: 'Infection ORL',
    description: 'Atteinte ORL predominante avec syndrome inflammatoire modere.',
    symptoms: ['Mal de gorge', 'Odynophagie', 'Rhinorrhee', 'Nez bouche', 'Eternuements', 'Cephalees'],
  },
  {
    id: 'gastro-enterite',
    label: 'Gastro enterite',
    description: 'Syndrome digestif aigu infectieux probable.',
    symptoms: ['Nausees', 'Vomissements', 'Diarrhee', 'Douleur abdominale diffuse', 'Deshydratation', 'Asthenie'],
  },
  {
    id: 'asthme-aigu',
    label: 'Crise d asthme',
    description: 'Exacerbation bronchique avec obstruction reversible.',
    symptoms: ['Dyspnee', 'Respiration sifflante', 'Oppression thoracique', 'Toux seche', 'Polypnee', 'Anxiete'],
  },
  {
    id: 'ivu-basse',
    label: 'Infection urinaire basse',
    description: 'Syndrome urinaire irritatif sans signe de gravite immediate.',
    symptoms: ['Dysurie', 'Pollakiurie', 'Brulures mictionnelles', 'Douleur pelvienne', 'Fievre', 'Asthenie'],
  },
  {
    id: 'migraine-avec-aura',
    label: 'Migraine avec aura',
    description: 'Crise neurologique recurrente avec signes visuels.',
    symptoms: ['Migraine', 'Photophobie', 'Nausees', 'Vision floue', 'Scotome', 'Vomissements'],
  },
  {
    id: 'hta-decompensee',
    label: 'HTA decompensee',
    description: 'Syndrome cardio neurologique a surveiller et confirmer.',
    symptoms: ['Hypertension arterielle', 'Cephalees', 'Palpitations', 'Vision floue', 'Epistaxis', 'Anxiete'],
  },
  {
    id: 'dermatite-allergique',
    label: 'Dermatite allergique',
    description: 'Reaction cutanee inflammatoire avec prurit important.',
    symptoms: ['Eruption cutanee', 'Prurit', 'Plaques erythemateuses', 'Urticaire', 'Demangeaisons oculaires', 'Larmoiement'],
  },
  {
    id: 'trouble-anxieux',
    label: 'Trouble anxieux',
    description: 'Syndrome anxieux avec retentissement somatique.',
    symptoms: ['Anxiete', 'Palpitations', 'Troubles du sommeil', 'Attaques de panique', 'Irritabilite', 'Troubles de concentration'],
  },
];

export const allSymptomsFr = Array.from(new Set(symptomCategoriesFr.flatMap((category) => category.symptoms)));

export function getSymptomsByCategory(categoryId: string): string[] {
  return symptomCategoriesFr.find((category) => category.id === categoryId)?.symptoms ?? [];
}

export function pickRandomSymptomsFr(count = 6): string[] {
  const copy = [...allSymptomsFr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(1, Math.min(count, copy.length)));
}
