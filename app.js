const express = require('express');
const cors = require('cors');

const app = express();

// ─────────────────────────────────────────
// Middlewares
// ─────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json());

// ─────────────────────────────────────────
// Documentation Swagger (via CDN)
// ─────────────────────────────────────────

// Définition de l'API (OpenAPI 3.0)
const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'API Bancaire',
    version: '1.0.0',
    description: 'Système de gestion de comptes bancaires'
  },
  servers: [
    { url: 'https://api-bancaire-new.onrender.com', description: 'Production' },
    { url: 'http://localhost:3000', description: 'Local' }
  ],
  paths: {
    '/comptes': {
      get: {
        tags: ['Comptes'],
        summary: 'Lister tous les comptes',
        responses: {
          '200': { description: 'Liste des comptes retournée avec succès' }
        }
      },
      post: {
        tags: ['Comptes'],
        summary: 'Créer un nouveau compte',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['titulaire'],
                properties: {
                  titulaire: { type: 'string', example: 'Alice Dupont' },
                  soldeInitial: { type: 'number', example: 1000 }
                }
              }
            }
          }
        },
        responses: {
          '201': { description: 'Compte créé avec succès' },
          '400': { description: 'Données invalides' }
        }
      }
    },
    '/comptes/{id}': {
      get: {
        tags: ['Comptes'],
        summary: 'Obtenir un compte par ID',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 }
        ],
        responses: {
          '200': { description: 'Compte trouvé' },
          '404': { description: 'Compte non trouvé' }
        }
      },
      delete: {
        tags: ['Comptes'],
        summary: 'Supprimer un compte (solde doit être 0)',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 }
        ],
        responses: {
          '200': { description: 'Compte supprimé' },
          '400': { description: 'Solde non nul' },
          '404': { description: 'Compte non trouvé' }
        }
      }
    },
    '/comptes/{id}/depot': {
      post: {
        tags: ['Opérations'],
        summary: 'Faire un dépôt',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['montant'],
                properties: {
                  montant: { type: 'number', example: 500 }
                }
              }
            }
          }
        },
        responses: {
          '200': { description: 'Dépôt réussi' },
          '400': { description: 'Montant invalide' },
          '404': { description: 'Compte non trouvé' }
        }
      }
    },
    '/comptes/{id}/retrait': {
      post: {
        tags: ['Opérations'],
        summary: 'Faire un retrait',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['montant'],
                properties: {
                  montant: { type: 'number', example: 200 }
                }
              }
            }
          }
        },
        responses: {
          '200': { description: 'Retrait réussi' },
          '400': { description: 'Solde insuffisant' },
          '404': { description: 'Compte non trouvé' }
        }
      }
    },
    '/comptes/{id}/transactions': {
      get: {
        tags: ['Opérations'],
        summary: 'Historique des transactions',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 }
        ],
        responses: {
          '200': { description: 'Historique retourné' },
          '404': { description: 'Compte non trouvé' }
        }
      }
    }
  }
};

// Route : retourne le JSON Swagger
app.get('/api-docs.json', (req, res) => {
  res.json(swaggerSpec);
});

// Route : page HTML Swagger UI (chargée depuis CDN)
app.get('/api-docs', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>API Bancaire - Documentation</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: window.location.origin + '/api-docs.json',
      dom_id: '#swagger-ui',
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.SwaggerUIStandalonePreset],
      layout: 'BaseLayout',
      validatorUrl: null,
      tryItOutEnabled: true
    });
  </script>
</body>
</html>`);
});

// ─────────────────────────────────────────
// Base de données en mémoire
// ─────────────────────────────────────────
let comptes = [];
let transactions = [];

// ─────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────

// GET /comptes → lister tous les comptes
app.get('/comptes', (req, res) => {
  res.json(comptes);
});

// GET /comptes/:id → obtenir un compte
app.get('/comptes/:id', (req, res) => {
  const compte = comptes.find(c => c.id === parseInt(req.params.id));
  if (!compte) return res.status(404).json({ erreur: 'Compte non trouvé.' });
  res.json(compte);
});

// POST /comptes → créer un compte
app.post('/comptes', (req, res) => {
  const { titulaire, soldeInitial } = req.body;
  if (!titulaire || titulaire.trim() === '') {
    return res.status(400).json({ erreur: "Le champ 'titulaire' est obligatoire." });
  }
  const solde = typeof soldeInitial === 'number' && soldeInitial >= 0 ? soldeInitial : 0;
  const nouveauCompte = {
    id: comptes.length + 1,
    titulaire: titulaire.trim(),
    solde,
    creeLe: new Date().toISOString()
  };
  comptes.push(nouveauCompte);
  if (solde > 0) {
    transactions.push({
      id: transactions.length + 1,
      compteId: nouveauCompte.id,
      type: 'depot',
      montant: solde,
      soldeApres: solde,
      description: 'Dépôt initial',
      date: new Date().toISOString()
    });
  }
  res.status(201).json(nouveauCompte);
});

// POST /comptes/:id/depot → faire un dépôt
app.post('/comptes/:id/depot', (req, res) => {
  const compte = comptes.find(c => c.id === parseInt(req.params.id));
  if (!compte) return res.status(404).json({ erreur: 'Compte non trouvé.' });
  const { montant } = req.body;
  if (!montant || montant <= 0) return res.status(400).json({ erreur: 'Montant invalide.' });
  compte.solde += montant;
  transactions.push({
    id: transactions.length + 1,
    compteId: compte.id,
    type: 'depot',
    montant,
    soldeApres: compte.solde,
    description: 'Dépôt manuel',
    date: new Date().toISOString()
  });
  res.json({ message: 'Dépôt réussi', nouveauSolde: compte.solde });
});

// POST /comptes/:id/retrait → faire un retrait
app.post('/comptes/:id/retrait', (req, res) => {
  const compte = comptes.find(c => c.id === parseInt(req.params.id));
  if (!compte) return res.status(404).json({ erreur: 'Compte non trouvé.' });
  const { montant } = req.body;
  if (!montant || montant <= 0) return res.status(400).json({ erreur: 'Montant invalide.' });
  if (compte.solde < montant) return res.status(400).json({ erreur: 'Solde insuffisant.' });
  compte.solde -= montant;
  transactions.push({
    id: transactions.length + 1,
    compteId: compte.id,
    type: 'retrait',
    montant,
    soldeApres: compte.solde,
    description: 'Retrait manuel',
    date: new Date().toISOString()
  });
  res.json({ message: 'Retrait réussi', nouveauSolde: compte.solde });
});

// GET /comptes/:id/transactions → historique
app.get('/comptes/:id/transactions', (req, res) => {
  const compte = comptes.find(c => c.id === parseInt(req.params.id));
  if (!compte) return res.status(404).json({ erreur: 'Compte non trouvé.' });
  const historique = transactions.filter(t => t.compteId === compte.id);
  res.json(historique);
});

// DELETE /comptes/:id → supprimer un compte
app.delete('/comptes/:id', (req, res) => {
  const index = comptes.findIndex(c => c.id === parseInt(req.params.id));
  if (index === -1) return res.status(404).json({ erreur: 'Compte non trouvé.' });
  if (comptes[index].solde > 0) return res.status(400).json({ erreur: 'Solde non nul. Videz le compte avant suppression.' });
  comptes.splice(index, 1);
  res.json({ message: 'Compte supprimé avec succès.' });
});

// ─────────────────────────────────────────
// Démarrage du serveur
// ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🏦 Serveur lancé sur http://localhost:${PORT}`);
  console.log(`📘 Swagger UI  : http://localhost:${PORT}/api-docs`);
  console.log(`📄 Swagger JSON: http://localhost:${PORT}/api-docs.json`);
});