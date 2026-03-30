// server.js
/**
 * Wallet-Order System Backend
 * Express.js backend for wallet management and order creation.
 */

const express = require('express');
const bodyParser = require('body-parser');
const axios = require('axios'); // For calling fulfillment API
const app = express();
const PORT = 3000;

// Middleware to parse JSON request bodies
app.use(bodyParser.json());

// -------------------- In-Memory Data Stores --------------------
// In production, replace these with a real database (MongoDB/Postgres)

const wallets = {};  // { client_id: balance }
const ledger = [];   // [{ client_id, type: 'credit|debit', amount, timestamp }]
const orders = [];   // [{ order_id, client_id, amount, fulfillment_id, timestamp }]

// -------------------- Utility Functions --------------------

/**
 * Creates a ledger entry for a wallet transaction
 * @param {string} client_id 
 * @param {string} type 'credit' or 'debit'
 * @param {number} amount 
 */
function createLedgerEntry(client_id, type, amount) {
    ledger.push({
        client_id,
        type,
        amount,
        timestamp: new Date().toISOString(),
    });
}

/**
 * Simulate a call to a fulfillment API
 * In real scenario, replace this with actual API call
 * @param {object} order 
 * @returns {Promise<string>} fulfillment_id
 */
async function callFulfillmentAPI(order) {
    // Example: using placeholder API call
    try {
        // Simulate API call delay
        const response = await axios.post('https://jsonplaceholder.typicode.com/posts', order);
        return `fulfillment-${response.data.id}`; // Return a mock fulfillment ID
    } catch (err) {
        throw new Error('Fulfillment API failed');
    }
}

// -------------------- Admin Routes --------------------

// Credit Wallet
app.post('/admin/wallet/credit', (req, res) => {
    const { client_id, amount } = req.body;

    if (!client_id || amount === undefined || amount <= 0) {
        return res.status(400).json({ error: 'Invalid client_id or amount' });
    }

    // Initialize wallet if not exist
    if (!wallets[client_id]) wallets[client_id] = 0;

    wallets[client_id] += amount; // Credit wallet
    createLedgerEntry(client_id, 'credit', amount);

    res.json({ message: `Credited ${amount} to ${client_id}`, balance: wallets[client_id] });
});

// Debit Wallet
app.post('/admin/wallet/debit', (req, res) => {
    const { client_id, amount } = req.body;

    if (!client_id || amount === undefined || amount <= 0) {
        return res.status(400).json({ error: 'Invalid client_id or amount' });
    }

    if (!wallets[client_id] || wallets[client_id] < amount) {
        return res.status(400).json({ error: 'Insufficient balance' });
    }

    wallets[client_id] -= amount; // Debit wallet
    createLedgerEntry(client_id, 'debit', amount);

    res.json({ message: `Debited ${amount} from ${client_id}`, balance: wallets[client_id] });
});

// -------------------- Client Routes --------------------

// Create Order
app.post('/orders', async (req, res) => {
    const client_id = req.headers['client-id'];
    const { amount } = req.body;

    if (!client_id || amount === undefined || amount <= 0) {
        return res.status(400).json({ error: 'Invalid client_id or amount' });
    }

    if (!wallets[client_id] || wallets[client_id] < amount) {
        return res.status(400).json({ error: 'Insufficient wallet balance' });
    }

    // Deduct wallet balance
    wallets[client_id] -= amount;
    createLedgerEntry(client_id, 'debit', amount);

    // Create order object
    const order = {
        order_id: `order-${orders.length + 1}`,
        client_id,
        amount,
        fulfillment_id: null,
        timestamp: new Date().toISOString(),
    };

    // Call fulfillment API
    try {
        order.fulfillment_id = await callFulfillmentAPI(order);
        orders.push(order);
        res.json({ message: 'Order created', order });
    } catch (err) {
        // Rollback wallet deduction if fulfillment fails
        wallets[client_id] += amount;
        createLedgerEntry(client_id, 'credit', amount);
        res.status(500).json({ error: err.message });
    }
});

// -------------------- Get Wallet, Ledger & Orders (For Testing) --------------------
app.get('/wallets/:client_id', (req, res) => {
    const client_id = req.params.client_id;
    res.json({ client_id, balance: wallets[client_id] || 0 });
});

app.get('/ledger', (req, res) => res.json(ledger));
app.get('/orders', (req, res) => res.json(orders));

// -------------------- Global Error Handler --------------------
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Internal Server Error' });
});

// -------------------- Start Server --------------------
app.listen(PORT, () => {
    console.log(`Wallet-Order System running on http://localhost:${PORT}`);
});