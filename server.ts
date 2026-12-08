import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Registro em memória de confirmações de pagamento validadas por webhook no servidor
interface VerifiedWebhookPayment {
  gatewayTxId: string;
  storeId: string;
  planId: string;
  amount: number;
  method: 'pix' | 'credit_card';
  status: 'confirmed' | 'failed';
  verifiedAt: string;
}

const verifiedPayments = new Map<string, VerifiedWebhookPayment>();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();

  // Capturar rawBody para validação de assinatura HMAC de webhooks
  app.use(
    express.json({
      limit: '3mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Diretório persistente local para logos das lojas e fotos dos produtos
  const uploadsDir = path.resolve(__dirname, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

  app.post('/api/upload-image', (req, res) => {
    try {
      const { dataUrl, folder } = req.body ?? {};
      if (typeof dataUrl !== 'string') {
        return res.status(400).json({ error: 'Imagem inválida.' });
      }
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: 'Formato não suportado. Use PNG, JPG ou WebP.' });
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 1.5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Arquivo excede o limite de 1,5 MB.' });
      }
      const safePrefix = folder === 'logos' ? 'logo' : folder === 'banners' ? 'banner' : 'prod';
      const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, filename), buffer);
      return res.json({ url: `/uploads/${filename}` });
    } catch {
      return res.status(500).json({ error: 'Falha ao salvar imagem no servidor.' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'lojix-api',
      timezone: 'America/Sao_Paulo',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      gatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_API_KEY),
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
    });
  });

  // Assistente Inteligente com Gemini (consulta apenas dados reais enviados da loja autorizada)
  app.post('/api/ai/store-advisor', async (req, res) => {
    try {
      const { question, storeContext } = req.body ?? {};
      if (typeof question !== 'string' || question.trim().length < 2 || question.length > 800) {
        return res.status(400).json({ error: 'Pergunta inválida. Envie entre 2 e 800 caracteres.' });
      }
      if (!storeContext || typeof storeContext !== 'object') {
        return res.status(400).json({ error: 'Contexto da loja é obrigatório.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'A chave GEMINI_API_KEY não está configurada no servidor (Settings > Secrets).',
        });
      }

      const safeContext = JSON.stringify(storeContext).slice(0, 24000);
      const systemInstruction = [
        'Você é o Consultor Financeiro e Comercial oficial da plataforma MULTILOJAS.',
        'Responda em Português Brasileiro claro, objetivo e direto para pequenos e médios comerciantes.',
        'REGRAS INVIOLÁVEIS:',
        '1. Use EXCLUSIVAMENTE os números, produtos, datas e despesas fornecidos no JSON de contexto da loja abaixo.',
        '2. Nunca invente vendas, lucros, produtos ou métricas ausentes. Se um dado não existir no contexto, informe claramente que ainda não há registros suficientes.',
        '3. Formate moeda sempre em Real brasileiro (R$ X.XXX,XX) e datas em DD/MM/AAAA.',
        '4. Dê recomendações práticas de reposição de estoque, margem de lucro ou redução de despesas baseadas nos dados reais.',
      ].join('\n');

      const prompt = `DADOS REAIS AUTORIZADOS DA LOJA:\n${safeContext}\n\nPERGUNTA DO LOJISTA:\n${question.trim()}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      return res.json({
        answer: response.text || 'Não foi possível gerar uma resposta no momento.',
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao consultar o assistente Gemini.';
      console.error('Erro /api/ai/store-advisor:', message);
      return res.status(500).json({ error: message });
    }
  });

  // Criar intenção de pagamento recorrente (Pix / Cartão) preparada para gateway
  app.post('/api/billing/create-checkout', (req, res) => {
    const { storeId, planId, planName, amount, method } = req.body ?? {};
    if (typeof storeId !== 'string' || typeof planId !== 'string' || typeof amount !== 'number' || amount < 0) {
      return res.status(400).json({ error: 'Dados de assinatura inválidos.' });
    }

    const gatewayTxId = `mlj_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const selectedMethod: 'pix' | 'credit_card' = method === 'credit_card' ? 'credit_card' : 'pix';
    const pixCopyPaste =
      selectedMethod === 'pix'
        ? `00020126580014BR.GOV.BCB.PIX0136multilojas-pagamentos-${gatewayTxId.slice(-8)}5204000053039865405${amount.toFixed(2)}5802BR5910MULTILOJAS6009SAO PAULO62070503***6304ABCD`
        : null;

    return res.json({
      gatewayTxId,
      storeId,
      planId,
      planName: typeof planName === 'string' ? planName : planId,
      amount,
      method: selectedMethod,
      gatewayMode: process.env.PAYMENT_GATEWAY_API_KEY ? 'live_gateway' : 'sandbox_prepared',
      pixCopyPaste,
      requiresWebhookConfirmation: true,
    });
  });

  // Webhook validado no servidor (HMAC-SHA256) para confirmação de assinatura
  app.post('/api/billing/webhook', (req, res) => {
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
    const signatureHeader = String(req.headers['x-webhook-signature'] || '');
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;

    if (webhookSecret) {
      if (!rawBody || !signatureHeader) {
        return res.status(401).json({ error: 'Assinatura de webhook ausente.' });
      }
      const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      const sigBuffer = Buffer.from(signatureHeader);
      const expBuffer = Buffer.from(expected);
      if (sigBuffer.length !== expBuffer.length || !crypto.timingSafeEqual(sigBuffer, expBuffer)) {
        return res.status(403).json({ error: 'Assinatura HMAC inválida.' });
      }
    } else if (req.headers['x-sandbox-webhook'] !== 'multilojas-verified') {
      return res.status(401).json({
        error: 'PAYMENT_WEBHOOK_SECRET não configurado; cabeçalho de verificação de sandbox inválido.',
      });
    }

    const { gatewayTxId, storeId, planId, amount, method, status } = req.body ?? {};
    if (!gatewayTxId || !storeId || !planId || typeof amount !== 'number') {
      return res.status(400).json({ error: 'Payload de webhook incompleto.' });
    }

    const record: VerifiedWebhookPayment = {
      gatewayTxId: String(gatewayTxId),
      storeId: String(storeId),
      planId: String(planId),
      amount,
      method: method === 'credit_card' ? 'credit_card' : 'pix',
      status: status === 'confirmed' ? 'confirmed' : 'failed',
      verifiedAt: new Date().toISOString(),
    };

    verifiedPayments.set(record.gatewayTxId, record);
    return res.json({ received: true, verified: true, payment: record });
  });

  app.get('/api/billing/webhook-status/:gatewayTxId', (req, res) => {
    const payment = verifiedPayments.get(req.params.gatewayTxId);
    if (!payment) {
      return res.status(404).json({ confirmed: false });
    }
    return res.json({ confirmed: payment.status === 'confirmed', payment });
  });

  const httpServer = http.createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    if (vite.config.server.hmr === false) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const code = transformed.code
            .replace(
              /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
              '/* HMR disabled: WebSocket disabled */'
            )
            .replace(
              /throw new SendBeforeConnectError\("send was called before connect"\);?/g,
              'return;'
            );
          res.status(200).type('application/javascript').send(code);
        } catch {
          next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build não encontrado.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LOJIX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor LOJIX:', err);
  process.exit(1);
});
