// Operator inputs for NEW analysis plans. Existing broker orders keep their levels.
const TAPRO_BALANCED_INPUTS={maxRR:2.2,minStopATR:0.75,adverseMoveATR:0.5,nearEntryATR:1.0};
// Pending impulse guard: M15 ATR units, closed-bar break required. Not optimized win rates.
const TAPRO_ENTRY_SAFETY_INPUTS={m1ImpulseATR:0.75,m5ImpulseATR:1.25,closeLocation:0.75,breakoutSpreadMult:1.0};
// ===== ตั้งค่าหลบข่าว: แก้เฉพาะค่าด้านล่าง แล้ว Deploy รุ่นใหม่ทับลิงก์เดิม =====
const NEWS_GUARD_ENABLED = true;          // เปิด/ปิดระบบหลบข่าว
const NEWS_BEFORE_MINUTES = 15;           // งดเข้าใหม่ / ยกเลิก Pending ก่อนข่าว (นาที)
const NEWS_AFTER_MINUTES = 15;            // งดเข้าใหม่หลังข่าว (นาที)
const NEWS_MIN_IMPACT = 'High';           // High / Medium / Low
const NEWS_CANCEL_PENDING_ENABLED = true; // ยกเลิกเฉพาะ Pending; ไม่ปิด Position ที่ Fill แล้ว
const NEWS_API_BASE_URL = 'https://anything-mrna-work-voted.trycloudflare.com';
const NEWS_MAX_DATA_AGE_MINUTES = 45;      // ข้อมูลข่าวเก่ากว่านี้: งดเปิดเพิ่ม แต่ติดตาม TP/SL ต่อ

// ปรับคุณภาพแผน: คะแนนจัดอันดับไม่ใช่ QC หรือเปอร์เซ็นต์ชนะ
const PLAN_QUALITY = Object.freeze({
  enabled: true,
  stopAlternatives: 3,                  // แนว M15 / ขอบโซน สูงสุด 3 แนว และเทียบ H1 ที่ยืนยันแล้วเมื่อมี
  targetAlternatives: 3,                // เป้าจริงก่อนแนวขวาง สูงสุด 3 ตัวเลือก; ส่งออก TP เดียว
  stopNoiseLookback: 20,               // ใช้ค่ากลางไส้เทียน M15 ที่ปิดแล้ว เผื่อความผันผวนรอบแนว SL
  stopNoiseAtrCap: 0.35,               // เพดานเฉพาะ Buffer จากไส้เทียน ไม่ใช่ระยะ SL ทั้งหมด
  stopClusterAtr: 0.20,                // รวมแนว M15 ใกล้กันเป็นโซนเดียว; ไม่ขยายไปหาแนวไกลเรื่อย ๆ
  daytradeHorizonMinutes: 180,          // ช่วงย้อนหลังสำหรับเทียบระยะ TP (ใช้จัดอันดับ ไม่บังคับปิด)
  pendingStructureGuard: true,         // ตรวจโครงสร้างเฉพาะแผนใหม่ที่ยังไม่เข้า
  pendingConfirmBars: 2,               // แท่ง M15 ปิดยืนยัน; H1 ต้องปิดครบชั่วโมงหลังสร้างแผน
  skipAiWithoutCandidate: true         // ไม่มีแผนผ่านกฎจริง: รายงานเหตุผลและเก็บ Paper โดยไม่เรียก AI
});
// รอบเฝ้าระวังยังทุก 5 นาที; แผนใหม่ส่งกำหนดหมดอายุ Pending ก่อนข่าวให้ EA เพิ่มด้วย
// ใช้เวลา UTC จาก API ภายในระบบ ไม่ต้องบวก/ลบ 7 ชั่วโมงเอง
// ============================================================================
const Retries = 1;
const QC_PASS_MIN = 70;
const AUTO_AI_MODEL = 'openai/gpt-6.1-sol-pro';    
const Username      = '2-more-google/6.1-sol-pro';
const Analyze_Symbol    = ['XAU/USD'];
const Hour_Rate_Reset = 6;      // ชั่วโมง
const MAX_ORDER_AGE_MS = Hour_Rate_Reset * 60 * 60 * 1000; 

//---------------------------------------------------------------------//
/** ── Analytics Endpoint ───────────────────────────── */
const ANALYTICS_ENDPOINT = PropertiesService.getScriptProperties().getProperty('ANALYTICS_ENDPOINT') || '';
const ANALYTICS_TIMEOUT_MS = 5000;

////////////////////////////////// autoAnalyzeSymbols AI //////////////////////////////////

const MODEL = PropertiesService.getScriptProperties().getProperty('MODEL');
const SHEET_ID = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
const ADMIN_EMAIL = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL');
const FMP_CANDLE = PropertiesService.getScriptProperties().getProperty('FMP_CANDLE');
const CUSTOM_SYMBOLS = ['CLUSD'];
const TIME_OFFSET_MS = 0;

////////////////////////////////// MODEL AI //////////////////////////////////
//openrouter API
const OPENROUTER_API_KEY = PropertiesService.getScriptProperties().getProperty('OPENROUTER_API_KEY') || '';
const OPENROUTER_AI_MODEL = 'openai/gpt-5.4'; 
const OPENROUTER_URL = 'https://openrouter.ai/api/v1';
const BASS_API_KEY = PropertiesService.getScriptProperties().getProperty('BASS_API_KEY') || '';
const BASS_AI_MODEL = 'openai/chatgpt-4o-latest'; 
const BASS_URL = 'https://openrouter.ai/api/v1';

//openai API
const OPENAI_API_KEY = PropertiesService.getScriptProperties().getProperty('OPENAI_API_KEY');
const DEFAULT_AI_MODEL = 'chatgpt-4o-latest';
const OPENAI_URL = 'https://api.openai.com/v1';

// ★ NEW: MiniMax (OpenAI-compatible API)
const MINIMAX_API_KEY = PropertiesService.getScriptProperties().getProperty('MINIMAX_API_KEY');
const MINIMAX_URL = 'https://api.minimax.io/v1';
const MINIMAX_AI_MODEL = 'MiniMax-M2.7'; // หรือ 'MiniMax-M2.7-highspeed'

//X.ai Grok-3
const GROK_API_KEY = PropertiesService.getScriptProperties().getProperty('GROK_API_KEY');
const GROK_AI_MODEL = 'grok-4-0709';
const GROK_URL = 'https://api.x.ai/v1';
const OPENCODE_API_KEY = PropertiesService.getScriptProperties().getProperty('OPENCODE_API_KEY') || '';
const OPENCODE_GO_URL = 'https://opencode.ai/zen/go/v1';
const OPENCODE_GO_AI_MODEL = 'opencode-go/qwen3.6-plus';

// Gemini API (Google AI for Developers) - OpenAI compatibility endpoint
const GEMINI_API_KEY = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const GEMINI_AI_MODEL = 'gemini-3.1-pro-preview'; // default แนะนำ

// ★ NEW: Alibaba Cloud Qwen (DashScope)
// พี่เบสอย่าลืมไปเพิ่ม Property ชื่อ 'QWEN_API_KEY' ใน Script Properties นะครับ
const QWEN_API_KEY = PropertiesService.getScriptProperties().getProperty('QWEN_API_KEY');
const QWEN_URL = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'; 
////////////////////////////////// MODEL AI //////////////////////////////////

/** ── TPMost Delayed Activation Config ───────────────────────── */
const TPMOST_DELAY_MS     = 30 * 60 * 1000;  // 30 นาที
const TPMOST_CHECK_LIMIT  = 6;               // ครบ 6 รอบ checkAllAlerts

// NEW — Per-run in-memory cache (ล้างทุกรัน)
const RUN_CACHE = { runId: null, candles: new Map() };

function getTPMostCounterKey(runId, symbol){
  return `TPM_COUNT_${String(runId).trim()}_${String(symbol).trim()}`;
}

/**
 * ลบตัวนับของ run+symbol เดียว
 */
function cleanupTPMostCounter(runId, symbol) {
  try {
    PropertiesService.getScriptProperties()
      .deleteProperty(getTPMostCounterKey(runId, symbol));
  } catch (e) {
    Logger.log(`cleanupTPMostCounter error: ${e.message}`);
  }
}

/************************************************************
 * ADD: Primary TP1 mode switch
 * ระบบนี้ใช้ Entry / SL / TP1 เป็นหลัก
 * TP2 / TP3 มีไว้กัน endpoint/schema พังเท่านั้น
 ************************************************************/
function isPrimaryTP1Mode() {
  try {
    const v = PropertiesService.getScriptProperties().getProperty('USE_MULTI_TP_WORKFLOW');
    return String(v || 'false').toLowerCase().trim() !== 'true';
  } catch (e) {
    return true;
  }
}

/************************************************************
 * REPLACE: cleanupTPMostCountersByRunId(runId)
 * แก้บั๊กเดิมที่เรียก cleanupTPMostCounter(runId, symbol)
 * ทั้งที่ symbol ไม่มีใน scope
 ************************************************************/
function cleanupTPMostCountersByRunId(runId) {
  try {
    const props  = PropertiesService.getScriptProperties();
    const all    = props.getProperties();
    const prefix = `TPM_COUNT_${String(runId).trim()}_`;

    let removed = 0;

    Object.keys(all).forEach(key => {
      if (key.startsWith(prefix)) {
        props.deleteProperty(key);
        removed++;
      }
    });

    if (removed > 0) {
      Logger.log(`🧹 cleanupTPMostCountersByRunId removed ${removed} keys for runId=${runId}`);
    }
  } catch (e) {
    Logger.log(`cleanupTPMostCountersByRunId error: ${e.message}`);
  }
}

/**
 * กวาดคีย์ TPM_COUNT_* ที่ไม่มี TPMost Pending เหลือแล้ว
 * เอาไว้ล้างของเก่าค้างใน Properties
 */
function cleanupOrphanTPMostCounters() {
  try {
    const props = PropertiesService.getScriptProperties();
    const all   = props.getProperties();

    const validKeys = new Set(
      getAlerts()
        .filter(a => String(a.alertType).trim() === 'TPMost' &&
                     String(a.status).trim() === 'Pending')
        .map(a => getTPMostCounterKey(a.runId, a.symbol))
    );

    let removed = 0;

    Object.keys(all).forEach(key => {
      if (!key.startsWith('TPM_COUNT_')) return;

      if (!validKeys.has(key)) {
        props.deleteProperty(key);
        removed++;
      }
    });

    if (removed > 0) {
      Logger.log(`🧹 cleanupOrphanTPMostCounters removed ${removed} keys`);
    }
  } catch (e) {
    Logger.log(`cleanupOrphanTPMostCounters error: ${e.message}`);
  }
}


/*****************************************************************
 * ATR_RULES  –  tuned 2025‑07‑28
 * • เหมาะกับสภาพตลาดปี​‑25 ที่ผันผวนสูงขึ้นแต่ range รายวันสั้นลง
 * • Day‑trade เพดาน max ลดเหลือ 6×ATR  (เดิม 8)
 * • Min/Max ของคู่พิเศษปรับตามสถิติ 90‑วันย้อนหลัง
 *****************************************************************/
const ATR_RULES = {
  /* ─────────────────────────── Day-trade (≈ 15 m-30 m idea) */
  daytrade : {
    min       : 0.30,
    max       : 6.0,
    flexible  : true,
    tolerance : 0.30,
    special   : {
      'EUR'   : { min:0.25, max:6.0,  tolerance:0.30 },
      'AUD'   : { min:0.25, max:6.0,  tolerance:0.30 },
      'GBPJPY': { min:0.45, max:10.0, tolerance:0.45 },
      'JPY'   : { min:0.35, max:9.0,  tolerance:0.40 },
      'XAU'   : { min:0.30, max:12.0, tolerance:0.45 },
      'WTI'   : { min:0.25, max:6.0,  tolerance:0.40 }
    }
  },

  /* ─────────────────────────── Swing-trade (≥ 4 h idea) */
  swingtrade : {
    min       : 0.40,
    max       : 25.0,
    flexible  : true,
    tolerance : 0.50,
    special   : {
      'EUR'   : { min:0.50, max:15.0, tolerance:0.50 },
      'AUD'   : { min:0.50, max:15.0, tolerance:0.50 },
      'GBPJPY': { min:0.70, max:25.0, tolerance:0.60 },
      'JPY'   : { min:0.60, max:20.0, tolerance:0.60 },
      'XAU'   : { min:0.80, max:12.0, tolerance:0.70 },
      'WTI'   : { min:0.20, max:15.0, tolerance:0.60 }
    }
  },

  /* ─────────────────────────── Scalping (≤ 5 m idea) */
  scalping : {
    min       : 0.12,
    max       : 4.0,
    flexible  : true,
    tolerance : 0.25,
    special   : {
      'EUR'   : { min:0.10, max:3.5, tolerance:0.25 },
      'AUD'   : { min:0.10, max:3.5, tolerance:0.25 },
      'GBPJPY': { min:0.15, max:6.0, tolerance:0.35 },
      'JPY'   : { min:0.12, max:5.0, tolerance:0.30 },
      'XAU'   : { min:0.25, max:8.0, tolerance:0.40 },
      'WTI'   : { min:0.08, max:3.0, tolerance:0.30 }
    }
  }
};

/* ---------- Default pricing ถ้าไม่ประกาศ ---------- */
const DEFAULT_MODEL_PRICING = { promptPrice: 0, completionPrice: 0 };

/* ===== MODEL_PRICING (Updated including Qwen Direct) ===== */
const MODEL_PRICING = (() => {
  const obj = {};
  [
    /* model-id                                  , prompt ,  completion  */
    ['google/gemini-2.5-flash-preview-05-20:thinking',0.00015, 0.00060],
    ['openai/gpt-4.1'                               ,0.00200, 0.00800],
    ['google/gemini-2.5-pro'                        ,0.00250, 0.01000],
    ['google/gemini-2.5-flash'                      ,0.00030, 0.00250],
    ['google/gemini-3.5-flash'                      ,0.00150, 0.00900],
    ['google/gemini-2.5-pro-preview'                ,0.00250, 0.01000],
    ['gemini-3.1-pro-preview'                       ,0.00200, 0.01200],
    ['google/gemini-3.1-pro-preview'                       ,0.00200, 0.01200],
    ['anthropic/claude-sonnet-5.5'                  ,0.00200, 0.01000],
    ['anthropic/claude-opus-5'                  ,0.00500, 0.02500],
    ['openai/o4-mini-high'                          ,0.00060, 0.00240],
    ['deepseek/deepseek-r1-0528'                    ,0.00045, 0.00215],
    ['deepseek/deepseek-r1-0528:free'               ,0.00000, 0.00000],
    ['deepseek/deepseek-chat-v3-0324'               ,0.00028, 0.00088],
    ['deepseek/deepseek-chat-v3-0324:free'          ,0.00000, 0.00000],
    ['anthropic/claude-sonnet-4.6'                    ,0.00300, 0.01500],
    ['openai/o1'                                    ,0.01500, 0.06000],
    ['openai/chatgpt-4o-latest'                     ,0.00500, 0.01500],
    ['chatgpt-4o-latest'                            ,0.00500, 0.01500],
    ['openai/o3'                                    ,0.00200, 0.00800],
    ['o3-2025-04-16'                                ,0.00200, 0.00800],
    ['o3'                                           ,0.00200, 0.00800],
    ['openai/o3-pro'                                ,0.02000, 0.08000],
    ['grok-4'                                       ,0.01500, 0.07500],
    ['grok-4-0709'                                  ,0.01500, 0.07500],
    ['x-ai/grok-4'                                  ,0.01500, 0.07500],
    ['grok-3'                                       ,0.00300, 0.01500],
    ['x-ai/grok-3'                                  ,0.00300, 0.01500],
    ['openai/gpt-oss-120b'                          ,0.00009, 0.00045],
    ['openai/gpt-5.4'                                 ,0.00125, 0.01000],
    ['openai/gpt-6.1-sol-pro'                                 ,0.00200, 0.01000],
    // Qwen Pricing (Direct Alibaba DashScope)
    // ราคาโดยประมาณ qwen-max: Input $0.0016 / Output $0.0064 (ต่อ 1k tokens)
    ['qwen-max'                                     ,0.00160, 0.00640],
    ['qwen-plus'                                    ,0.00040, 0.00120],
    ['qwen-turbo'                                   ,0.00008, 0.00024],
    ['qwen/qwen3-max'                               ,0.00160, 0.00640], // เผื่อเรียกแบบมี prefix
    ['qwen/qwen-max'                                ,0.00160, 0.00640],
    ['qwen/qwen3-max-thinking'                      ,0.00160, 0.00640],   
    ['x-ai/grok-4.20'                               ,0.00200, 0.00600],  
    ['MiniMax-M2.7'           ,0.00030, 0.00120],
    ['MiniMax-M2.7-highspeed' ,0.00060, 0.00240],
    ['MiniMax-M2.5'           ,0.00030, 0.00120],
    ['MiniMax-M2.5-highspeed' ,0.00060, 0.00240],
    ['M2-her'                 ,0.00030, 0.00120],
    ['minimax/MiniMax-M2.7'           ,0.00030, 0.00120],
    ['minimax/MiniMax-M2.7-highspeed' ,0.00060, 0.00240],
    ['minimax/MiniMax-M2.5'           ,0.00030, 0.00120],
    ['minimax/MiniMax-M2.5-highspeed' ,0.00060, 0.00240],
    ['minimax/M2-her'                 ,0.00030, 0.00120],

['opencode-go/qwen3.6-plus'   ,0.00050, 0.00300],
['opencode-go/qwen3.5-plus'   ,0.00020, 0.00120],
['opencode-go/glm-5.1'        ,0.00140, 0.00440],
['opencode-go/glm-5'          ,0.00100, 0.00320],
['opencode-go/kimi-k2.5'      ,0.00060, 0.00300],
['opencode-go/kimi-k2.6'      ,0.00095, 0.00400],
['opencode-go/deepseek-v4-pro',0.00055, 0.00220],
['opencode-go/deepseek-v4-flash',0.00012, 0.00048],
['opencode-go/mimo-v2.5'      ,0.00030, 0.00120],
['opencode-go/mimo-v2.5-pro'  ,0.00060, 0.00240],
  ].forEach(([m,p,c]) => obj[m] = { promptPrice: p, completionPrice: c });
  return obj;
})();

/* ===== MODEL_CONTEXT_LIMIT (Updated) ===== */
const MODEL_CONTEXT_LIMIT = Object.fromEntries([
  ['google/gemini-2.5-flash-preview-05-20:thinking',1048576],
  ['google/gemini-2.5-pro-preview'                 ,1048576],
  ['google/gemini-2.5-pro'                         ,1048576],
  ['gemini-3.1-pro-preview'                        ,1048576],
  ['google/gemini-3.1-pro-preview'                        ,1048576],
  ['google/gemini-2.5-flash'                       ,1048576],
  ['google/gemini-3.5-flash'                       ,1048576],
  ['anthropic/claude-sonnet-5.5'                   ,200000 ],
  ['openai/o4-mini-high'                           ,200000 ],
  ['deepseek/deepseek-r1-0528'                     ,163840 ],
  ['deepseek/deepseek-r1-0528:free'                ,163840 ],
  ['anthropic/claude-opus-4.1'                     ,200000 ],
  ['anthropic/claude-opus-5'                     ,200000 ],
  ['openai/o1'                                     ,200000 ],
  ['x-ai/grok-3'                                   ,131072 ],
  ['grok-3'                                        ,131072 ],
  ['grok-4'                                        ,131072 ],
  ['grok-4-0709'                                   ,131072 ],
  ['openai/o3-pro'                                 ,200000 ],
  ['o3'                                            ,200000 ],
  ['o3-2025-04-16'                                 ,200000 ],
  ['openai/o3'                                     ,200000 ],
  ['deepseek/deepseek-chat-v3-0324'                ,163840 ],
  ['deepseek/deepseek-chat-v3-0324:free'           ,163840 ],
  ['openai/gpt-6.1-sol-pro'                           ,1050000],
  ['openai/gpt-oss-120b'                           ,131072 ],
  ['openai/gpt-4.1'                                ,1048576],
  ['openai/gpt-5.4'                                  ,120000 ],
['opencode-go/qwen3.6-plus'     ,128000],
['opencode-go/qwen3.5-plus'     ,128000],
['opencode-go/glm-5.1'          ,128000],
['opencode-go/glm-5'            ,128000],
['opencode-go/kimi-k2.5'        ,128000],
['opencode-go/kimi-k2.6'        ,128000],
['opencode-go/deepseek-v4-pro'  ,128000],
['opencode-go/deepseek-v4-flash',128000],
['opencode-go/mimo-v2.5'        ,128000],
['opencode-go/mimo-v2.5-pro'    ,128000],
  // Qwen Context Limit
  ['qwen-max'                                      ,30000 ], // Safe limit from ~32k
  ['qwen-plus'                                     ,128000],
  ['qwen-turbo'                                    ,128000],
  ['qwen/qwen3-max'                                ,30000 ],
  ['qwen/qwen3-max-thinking'                       ,30000 ],
  ['x-ai/grok-4.20'                                    ,128000],
  ['MiniMax-M2.7'           ,204800],
  ['MiniMax-M2.7-highspeed' ,204800],
  ['MiniMax-M2.5'           ,204800],
  ['MiniMax-M2.5-highspeed' ,204800],
  ['M2-her'                 ,64000],
  ['minimax/MiniMax-M2.7'           ,204800],
  ['minimax/MiniMax-M2.7-highspeed' ,204800],
  ['minimax/MiniMax-M2.5'           ,204800],
  ['minimax/MiniMax-M2.5-highspeed' ,204800],
  ['minimax/M2-her'                 ,64000],
]);

/* ---------- ตั้งค่าสัญลักษณ์ที่ต้องการ ---------- */
const PRICE_SYMBOLS = [
  'XAUUSD',   // Gold
  'BTCUSD'
];

// โควตสกุลเงินที่เราจะรองรับ
const QUOTE_CURRENCIES = [
  'USD', 'BTC', 'ETH', 'EUR', 'JPY', 'AUD', 'NZD', 'GBP', 'CHF', 'CAD'
];

/**
 * Master Scheduler
 * – เรียกทุก 5 นาทีเสมอ
 * – check / cancel / alert รันทุกครั้ง
 * – check for setups every 15 minutes when there is no open order; automatic AI calls are at least 60 minutes apart.
 */
function masterScheduler() {
  /* 1) นอกเวลาทำการ – ยกเลิกเฉพาะออเดอร์ที่ยังไม่เข้า แล้วออก */
  if (!isWithinOperationalHours()) {
    L('masterScheduler ⏸️  นอกช่วงเวลาทำการ – checkAllAlerts() + ยกเลิกเฉพาะออเดอร์ยังไม่เข้า');
    checkAllAlerts(false, true); // Replay Entry/exits before closing unfilled plans.
    taproPaperMonitorSafe_(false, true);
    return;
  }

  /* 2) ภายในเวลาทำการ – ใช้ ScriptLock ป้องกันซ้อนรอบ */
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) {         // 3 วินาที
    Logger.log('masterScheduler: ไม่ได้ lock – ข้ามรอบนี้');
    return;
  }

  try {
    L('🔄 เริ่ม masterScheduler');

    /* งานที่ต้องรันทุก 5 นาที */
    checkAllAlerts(true);
    if(typeof taproDiagFlushSafe_==='function')taproDiagFlushSafe_();
    taproPaperMonitorSafe_(true);
    cleanupOrphanTPMostCounters();

    // The master already holds the script lock; do not reacquire/release it inside.
    taproAutoAnalyzeSymbols_(true);

    L('✅ masterScheduler เสร็จสิ้น');
  } catch (err) {
    L(`❌ masterScheduler Error: ${err.message}`);
  } finally {
    lock.releaseLock();
    try { taproLifecycleFlush_(); } finally { flushLogBuffer(); }
  }
}

/**
 * ตั้งค่า Trigger สำหรับ masterScheduler ทุก 5 นาที
 */
function setupMasterScheduler() {
  // ลบ trigger เก่าก่อน
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => {
    if (trigger.getHandlerFunction() === 'masterScheduler') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  
  // สร้าง trigger ใหม่
  ScriptApp.newTrigger('masterScheduler')
    .timeBased()
    .everyMinutes(5)
    .create();
    
  Logger.log('✅ ตั้งค่า masterScheduler trigger ทุก 5 นาทีเรียบร้อย');
}

const PRIMARY_TREND_STRONG   = 14; // 14-18 = strong HTF lock
const PRIMARY_TREND_MODERATE = 9;  // 9-13  = moderate bias
const PRIMARY_TREND_WEAK_SKIP = 4; // <4    = no edge / skip

function normalizeEntrySideFromType(type) {
  const s = String(type || '').toLowerCase();
  if (s.includes('buy'))  return 'buy';
  if (s.includes('sell')) return 'sell';
  return 'none';
}

function getPrimaryTrendBias(symbol) {
  try {
    const t = analyzeTrend15m(symbol) || {};
    const trend = String(t.trend || 'Neutral');
    const strength = Number(t.strength || 0);

    return {
      trend,
      strength,
      dataReady: t.dataReady === true, dataReason: t.dataReason || 'HTF_DATA_NOT_READY',
      candleCounts: t.candleCounts || {},
      lockSide: trend === 'Bullish' ? 'buy' : trend === 'Bearish' ? 'sell' : 'none',
      isStrong: strength >= PRIMARY_TREND_STRONG,
      isModerate: strength >= PRIMARY_TREND_MODERATE
    };
  } catch (e) {
    return {
      trend: 'Neutral',
      strength: 0, dataReady: false, dataReason: 'HTF_DATA_ERROR: ' + e.message, candleCounts: {},
      lockSide: 'none',
      isStrong: false,
      isModerate: false
    };
  }
}

function isCounterTrendType(type, primaryTrend) {
  const side = normalizeEntrySideFromType(type);
  if (!primaryTrend || side === 'none') return false;

  return (
    (primaryTrend.trend === 'Bullish' && side === 'sell') ||
    (primaryTrend.trend === 'Bearish' && side === 'buy')
  );
}


function taproMedian_(arr) {
  const a = (arr || []).map(Number).filter(Number.isFinite).sort((x,y)=>x-y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m-1] + a[m]) / 2;
}

function taproStructureState_(candles, lookback = 80, pivotWindow = 2) {
  const c = Array.isArray(candles) ? candles.slice(0, lookback) : [];
  const out = { trend:'Sideways', lastHigh:null, lastLow:null, prevHigh:null, prevLow:null, bos:null, choch:null, pivots:[] };
  if (c.length < pivotWindow * 2 + 8) return out;
  const piv=[];
  for (let i=pivotWindow;i<c.length-pivotWindow;i++) {
    const w=c.slice(i-pivotWindow,i+pivotWindow+1);
    const hi=Number(c[i].h), lo=Number(c[i].l);
    if (w.every(k=>Number(k.h)<=hi) && w.some(k=>Number(k.h)<hi)) piv.push({kind:'high',price:hi,index:i});
    if (w.every(k=>Number(k.l)>=lo) && w.some(k=>Number(k.l)>lo)) piv.push({kind:'low',price:lo,index:i});
  }
  out.pivots=piv;
  const hs=piv.filter(x=>x.kind==='high').sort((a,b)=>a.index-b.index);
  const ls=piv.filter(x=>x.kind==='low').sort((a,b)=>a.index-b.index);
  out.lastHigh=hs[0]||null; out.prevHigh=hs[1]||null; out.lastLow=ls[0]||null; out.prevLow=ls[1]||null;
  if (out.lastHigh && out.prevHigh && out.lastLow && out.prevLow) {
    const hh=out.lastHigh.price>out.prevHigh.price, hl=out.lastLow.price>out.prevLow.price;
    const lh=out.lastHigh.price<out.prevHigh.price, ll=out.lastLow.price<out.prevLow.price;
    if (hh && hl) out.trend='Bullish'; else if (lh && ll) out.trend='Bearish';
  }
  const close=Number(c[0].c);
  if (out.lastHigh && close>out.lastHigh.price) out.bos='Bullish';
  if (out.lastLow && close<out.lastLow.price) out.bos='Bearish';
  if (out.trend==='Bearish' && out.bos==='Bullish') out.choch='Bullish';
  if (out.trend==='Bullish' && out.bos==='Bearish') out.choch='Bearish';
  return out;
}

function taproRecentSweep_(candles, structure, tol) {
  const c=Array.isArray(candles)?candles.slice(0,8):[];
  const out={buySide:false,sellSide:false,buyLevel:null,sellLevel:null};
  if (!c.length) return out;
  const hi=structure?.lastHigh?.price, lo=structure?.lastLow?.price;
  if (Number.isFinite(hi)) {
    const hit=c.find(k=>Number(k.h)>hi+tol && Number(k.c)<hi);
    if (hit) { out.buySide=true; out.buyLevel=hi; }
  }
  if (Number.isFinite(lo)) {
    const hit=c.find(k=>Number(k.l)<lo-tol && Number(k.c)>lo);
    if (hit) { out.sellSide=true; out.sellLevel=lo; }
  }
  return out;
}

function taproDisplacement_(candles, atr) {
  const c=Array.isArray(candles)?candles.slice(0,20):[];
  if (c.length<5) return {direction:'None',ratio:0};
  const bodies=c.slice(1).map(k=>Math.abs(Number(k.c)-Number(k.o))).filter(Number.isFinite);
  const med=taproMedian_(bodies)||0;
  const k=c[0], body=Math.abs(Number(k.c)-Number(k.o)), range=Math.max(1e-9,Number(k.h)-Number(k.l));
  const threshold=Math.max((Number(atr)||0)*0.30, med*1.6);
  if (body<threshold || body/range<0.62) return {direction:'None',ratio:med?body/med:0};
  return {direction:Number(k.c)>Number(k.o)?'Bullish':'Bearish',ratio:med?body/med:0};
}

function taproFvgs_(candles, limit=8) {
  const c=Array.isArray(candles)?candles.slice(0,80):[]; const out=[];
  for (let i=0;i<c.length-2 && out.length<limit;i++) {
    const newer=c[i], older=c[i+2];
    if (Number(newer.l)>Number(older.h)) out.push({type:'Bullish',low:Number(older.h),high:Number(newer.l),index:i});
    else if (Number(newer.h)<Number(older.l)) out.push({type:'Bearish',low:Number(newer.h),high:Number(older.l),index:i});
  }
  return out;
}

function taproBreakoutState_(candles, atr, spread, liveSpot = null) {
  const c = Array.isArray(candles) ? candles.slice(0, 80) : [];
  const out = { acceptedUp:false, acceptedDown:false, retestUp:false, retestDown:false,
    priorHigh:null, priorLow:null, equilibrium:null, projectedUp:null, projectedDown:null,
    extensionUpATR:null, extensionDownATR:null };
  if (c.length < 20) return out;
  const a = Number(atr) || 0, sp = Number(spread) || 0;
  const spot = Number.isFinite(Number(liveSpot)) ? Number(liveSpot) : Number(c[0]?.c);
  const base = c.slice(4, Math.min(52, c.length));
  if (base.length < 12 || !Number.isFinite(spot)) return out;
  const highs = base.map(k=>Number(k.h)).filter(Number.isFinite);
  const lows = base.map(k=>Number(k.l)).filter(Number.isFinite);
  if (!highs.length || !lows.length) return out;
  const hi = Math.max(...highs), lo = Math.min(...lows), width = hi - lo;
  const tol = Math.max(sp * 2.5, a * 0.12);
  const recent = c.slice(0, 3);
  const upCloses = recent.filter(k=>Number(k.c) > hi + tol * 0.20).length;
  const downCloses = recent.filter(k=>Number(k.c) < lo - tol * 0.20).length;
  const body0 = Math.abs(Number(c[0].c) - Number(c[0].o));
  out.acceptedUp = upCloses >= 2 || (Number(c[0].c) > hi + tol && body0 >= a * 0.25);
  out.acceptedDown = downCloses >= 2 || (Number(c[0].c) < lo - tol && body0 >= a * 0.25);
  // Newest-first data: a retest must be a LATER candle than acceptance.
  // The breakout candle's own wick, or an earlier touch inside the old range,
  // cannot establish a completed retest of that breakout.
  const acceptedIndex=up=>{
    let closes=0;
    for(let i=recent.length-1;i>=0;i--) {
      const k=recent[i], close=Number(k.c), body=Math.abs(close-Number(k.o));
      if(up?close>hi+tol*.20:close<lo-tol*.20) closes++;
      if(closes>=2 || ((up?close>hi+tol:close<lo-tol) && body>=a*.25)) return i;
    }
    return -1;
  };
  out.acceptedUpIndex=out.acceptedUp?acceptedIndex(true):-1;
  out.acceptedDownIndex=out.acceptedDown?acceptedIndex(false):-1;
  out.retestUp = out.acceptedUp && c.slice(0, 3).some((k,i)=>i<out.acceptedUpIndex &&
    Number(k.l) <= hi + tol && Number(k.l) >= hi - Math.max(a * 0.55, tol * 2) && Number(k.c) >= hi - tol * 0.25);
  out.retestDown = out.acceptedDown && c.slice(0, 3).some((k,i)=>i<out.acceptedDownIndex &&
    Number(k.h) >= lo - tol && Number(k.h) <= lo + Math.max(a * 0.55, tol * 2) && Number(k.c) <= lo + tol * 0.25);
  out.priorHigh = hi; out.priorLow = lo; out.equilibrium = (hi + lo) / 2;
  const projection = Math.max(a * 1.25, Math.min(width * 0.382, a * 3.0));
  out.projectedUp = hi + projection;
  out.projectedDown = lo - projection;
  out.extensionUpATR = a > 0 ? (spot - hi) / a : null;
  out.extensionDownATR = a > 0 ? (lo - spot) / a : null;
  return out;
}

function taproInstitutionalContext_(symbol, structuralData, confirmationData, entryData, atr, spread, liveSpot = null) {
  const all=[...(structuralData||[]),...(confirmationData||[]),...(entryData||[])];
  const get=tf=>all.find(d=>String(d?.timeframe||'').toLowerCase()===tf);
  const d1=get('1d'), h4=get('4h'), h1=get('1h'), m15=get('15m'), m5=get('5m');
  const exec=m5||m15, value=m15||h1;
  const closedSpot=Number(exec?.candles?.[0]?.c ?? value?.candles?.[0]?.c);
  const spot=Number.isFinite(Number(liveSpot))?Number(liveSpot):closedSpot;
  const a=Number(atr)||0, sp=Number(spread)||0;
  const tol=Math.max(sp*2, Math.min(a*0.20, Number.isFinite(spot)?spot*0.0012:0));
  const s={d1:taproStructureState_(d1?.candles),h4:taproStructureState_(h4?.candles),h1:taproStructureState_(h1?.candles),m15:taproStructureState_(m15?.candles),m5:taproStructureState_(m5?.candles)};
  const breakout=taproBreakoutState_(m15?.candles,a,sp,spot);
  const rangeHi=Number.isFinite(breakout.priorHigh)?breakout.priorHigh:null;
  const rangeLo=Number.isFinite(breakout.priorLow)?breakout.priorLow:null;
  const eq=Number.isFinite(breakout.equilibrium)?breakout.equilibrium:null;
  let location='Unknown';
  if (Number.isFinite(eq)&&Number.isFinite(spot)&&Number.isFinite(rangeHi)&&Number.isFinite(rangeLo)) {
    const band=Math.max(a*0.10,(rangeHi-rangeLo)*0.05);
    location=spot<eq-band?'Discount':spot>eq+band?'Premium':'Equilibrium';
  }
  const sweep=taproRecentSweep_(exec?.candles,s.m5.lastHigh||s.m5.lastLow?s.m5:s.m15,tol);
  const disp=taproDisplacement_(exec?.candles,a);
  const fvgs=taproFvgs_(exec?.candles,8);
  const m15Fvgs=taproFvgs_(m15?.candles,8);
  const m15c=m15?.candles||[];
  const e25=calculateEMA(m15c.slice(0,220),25)[0], e50=calculateEMA(m15c.slice(0,220),50)[0];
  const zoneLo=Math.min(Number(e25),Number(e50)), zoneHi=Math.max(Number(e25),Number(e50));
  const recent15=m15c.slice(0,6);
  const zoneValid=Number.isFinite(zoneLo)&&Number.isFinite(zoneHi);
  const touchedValue=zoneValid&&recent15.some(k=>Number(k.l)<=zoneHi+tol&&Number(k.h)>=zoneLo-tol);
  const h1Bull=s.h1.trend==='Bullish'||s.h1.bos==='Bullish';
  const h1Bear=s.h1.trend==='Bearish'||s.h1.bos==='Bearish';
  const h4Bull=s.h4.trend==='Bullish'||s.h4.bos==='Bullish';
  const h4Bear=s.h4.trend==='Bearish'||s.h4.bos==='Bearish';
  const d1Bull=s.d1.trend==='Bullish'||s.d1.bos==='Bullish';
  const d1Bear=s.d1.trend==='Bearish'||s.d1.bos==='Bearish';
  const m15Bull=s.m15.trend==='Bullish'||s.m15.bos==='Bullish'||s.m15.choch==='Bullish';
  const m15Bear=s.m15.trend==='Bearish'||s.m15.bos==='Bearish'||s.m15.choch==='Bearish';
  const m5Bull=s.m5.trend==='Bullish'||s.m5.bos==='Bullish'||s.m5.choch==='Bullish';
  const m5Bear=s.m5.trend==='Bearish'||s.m5.bos==='Bearish'||s.m5.choch==='Bearish';
  const ctxBuy=(h1Bull?10:0)+(h4Bull?8:(!h4Bear?4:0))+(d1Bull?2:0);
  const ctxSell=(h1Bear?10:0)+(h4Bear?8:(!h4Bull?4:0))+(d1Bear?2:0);
  const pullbackHoldBuy=touchedValue&&zoneValid&&spot>=zoneLo-tol&&m15Bull;
  const pullbackHoldSell=touchedValue&&zoneValid&&spot<=zoneHi+tol&&m15Bear;
  const fvgBuy=fvgs.some(x=>x.type==='Bullish')||m15Fvgs.some(x=>x.type==='Bullish');
  const fvgSell=fvgs.some(x=>x.type==='Bearish')||m15Fvgs.some(x=>x.type==='Bearish');
  const setup=(mode,side,parts,eligible,reasons=[])=>({mode,side,...parts,score:parts.context+parts.location+parts.liquidity+parts.structure+parts.execution,eligible,reasons});
  const revBuy=setup('REVERSAL','buy',{context:ctxBuy,location:location==='Discount'?20:location==='Equilibrium'?10:0,liquidity:sweep.sellSide?20:0,structure:(s.m15.choch==='Bullish'?12:0)+(disp.direction==='Bullish'?8:0),execution:fvgBuy?10:0},
    sweep.sellSide&&location!=='Premium'&&(s.m15.choch==='Bullish'||disp.direction==='Bullish'),['needs sell-side sweep + bullish shift']);
  const revSell=setup('REVERSAL','sell',{context:ctxSell,location:location==='Premium'?20:location==='Equilibrium'?10:0,liquidity:sweep.buySide?20:0,structure:(s.m15.choch==='Bearish'?12:0)+(disp.direction==='Bearish'?8:0),execution:fvgSell?10:0},
    sweep.buySide&&location!=='Discount'&&(s.m15.choch==='Bearish'||disp.direction==='Bearish'),['needs buy-side sweep + bearish shift']);
  const contBuy=setup('PULLBACK_CONTINUATION','buy',{context:ctxBuy,location:location==='Discount'?18:location==='Equilibrium'?14:6,liquidity:pullbackHoldBuy?18:0,structure:(m15Bull?12:0)+((m5Bull||disp.direction==='Bullish')?8:0),execution:fvgBuy?10:5},
    h1Bull&&!h4Bear&&pullbackHoldBuy&&m15Bull&&(m5Bull||disp.direction==='Bullish'),['needs H1/M15 alignment + pullback hold + 5m confirmation']);
  const contSell=setup('PULLBACK_CONTINUATION','sell',{context:ctxSell,location:location==='Premium'?18:location==='Equilibrium'?14:6,liquidity:pullbackHoldSell?18:0,structure:(m15Bear?12:0)+((m5Bear||disp.direction==='Bearish')?8:0),execution:fvgSell?10:5},
    h1Bear&&!h4Bull&&pullbackHoldSell&&m15Bear&&(m5Bear||disp.direction==='Bearish'),['needs H1/M15 alignment + pullback hold + 5m confirmation']);
  const brkBuy=setup('BREAKOUT_RETEST','buy',{context:ctxBuy,location:12,liquidity:(breakout.acceptedUp?12:0)+(breakout.retestUp?8:0),structure:(m15Bull?12:0)+((m5Bull||disp.direction==='Bullish')?8:0),execution:(breakout.retestUp||fvgBuy)?10:0},
    breakout.acceptedUp&&breakout.retestUp&&h1Bull&&!h4Bear&&m15Bull&&(m5Bull||disp.direction==='Bullish'),['needs accepted breakout + retest + H1/M15/5m continuation']);
  const brkSell=setup('BREAKOUT_RETEST','sell',{context:ctxSell,location:12,liquidity:(breakout.acceptedDown?12:0)+(breakout.retestDown?8:0),structure:(m15Bear?12:0)+((m5Bear||disp.direction==='Bearish')?8:0),execution:(breakout.retestDown||fvgSell)?10:0},
    breakout.acceptedDown&&breakout.retestDown&&h1Bear&&!h4Bull&&m15Bear&&(m5Bear||disp.direction==='Bearish'),['needs accepted breakdown + retest + H1/M15/5m continuation']);
  const choose=list=>list.slice().sort((x,y)=>(Number(y.eligible)-Number(x.eligible))||(y.score-x.score))[0];
  const bestBuy=choose([revBuy,contBuy,brkBuy]), bestSell=choose([revSell,contSell,brkSell]);
  const toSide=best=>({context:best.context,location:best.location,liquidity:best.liquidity,structure:best.structure,execution:best.execution,total:best.score,bestMode:best.mode,eligible:best.eligible,bestSetup:best});
  const buy=toSide(bestBuy), sell=toSide(bestSell);
  let preferredSide='none';
  if (buy.eligible&&!sell.eligible) preferredSide='buy';
  else if (sell.eligible&&!buy.eligible) preferredSide='sell';
  else if (buy.eligible&&sell.eligible&&buy.total>=sell.total+5) preferredSide='buy';
  else if (buy.eligible&&sell.eligible&&sell.total>=buy.total+5) preferredSide='sell';
  const hybridState=preferredSide!=='none'?'READY_'+preferredSide.toUpperCase():(buy.eligible||sell.eligible?'DUAL_OR_CLOSE':'WAIT');
  const context={version:'HYBRID-BALANCED-LIMIT-20261004-v2',dataReady:!!(value&&exec&&Number.isFinite(spot)),spot,closedSpot,tolerance:tol,
    structure:s,dealingRange:{high:rangeHi,low:rangeLo,equilibrium:eq,location},breakout,sweep,displacement:disp,fvgs,m15Fvgs,
    valueZone:{ema25:Number.isFinite(Number(e25))?Number(e25):null,ema50:Number.isFinite(Number(e50))?Number(e50):null,touched:touchedValue},
    setups:{buy:{reversal:revBuy,continuation:contBuy,breakout:brkBuy},sell:{reversal:revSell,continuation:contSell,breakout:brkSell}},
    buy,sell,preferredSide,hybridState,d1Role:'context-only-for-daytrade'};
  context.planning=taproPlanningZones_(context,m15c,a,sp,{m15:m15c.length,h1:h1?.candles?.length||0,h4:h4?.candles?.length||0});
  return context;
}



/**
 * เช็คว่าใน TF เข้าไม้ มี pullback กลับเข้า value zone หรือยัง
 * ใช้ EMA20/EMA50 ของ entry timeframe เป็นโซนย่อ
 */
function hasValuePullback(entryData, primaryTrend, atr, symbol) {
  try {
    const data=Array.isArray(entryData)?entryData:[];
    const m15=data.find(d=>String(d?.timeframe||'').toLowerCase()==='15m')||data[0];
    const candles=m15?.candles||[];
    if (candles.length<40) return false;
    const trend=String(primaryTrend?.trend||'Neutral');
    const spot=Number(candles[0].c);
    const a=Number(atr)||0, spread=Number(getSymbolSpread(symbol)||0);
    const st=taproStructureState_(candles,80,2);
    const hi=Math.max(...candles.slice(0,80).map(k=>Number(k.h)).filter(Number.isFinite));
    const lo=Math.min(...candles.slice(0,80).map(k=>Number(k.l)).filter(Number.isFinite));
    const eq=(hi+lo)/2;
    const band=Math.max(a*0.10,(hi-lo)*0.05,spread*2);
    const sweep=taproRecentSweep_(candles,st,Math.max(spread*2,Math.min(a*0.2,spot*0.0012)));
    const disp=taproDisplacement_(candles,a);
    if (trend==='Bullish') {
      const value=spot<=eq+band;
      const confirmation=sweep.sellSide||disp.direction==='Bullish'||st.choch==='Bullish'||st.bos==='Bullish';
      if (value&&confirmation) return true;
    }
    if (trend==='Bearish') {
      const value=spot>=eq-band;
      const confirmation=sweep.buySide||disp.direction==='Bearish'||st.choch==='Bearish'||st.bos==='Bearish';
      if (value&&confirmation) return true;
    }
    const e20=calculateEMA(candles.slice(0,220),20)[0], e50=calculateEMA(candles.slice(0,220),50)[0];
    const tol=Math.max(spread*2.5,a*0.12);
    if (trend==='Bullish'&&Number.isFinite(e20)&&Number.isFinite(e50))
      return e20>=e50&&spot>e50-tol&&candles.slice(0,5).some(c=>Number(c.l)<=e20+tol);
    if (trend==='Bearish'&&Number.isFinite(e20)&&Number.isFinite(e50))
      return e20<=e50&&spot<e50+tol&&candles.slice(0,5).some(c=>Number(c.h)>=e20-tol);
    return false;
  } catch (e) {
    Logger.log('hasValuePullback institutional error: '+e.message);
    return false;
  }
}



function taproAutoAnalyzeSymbols_(lockAlreadyHeld = false, bypassCooldown = false) {
  const lock = LockService.getScriptLock();
  if (!lockAlreadyHeld && !lock.tryLock(5000)) {
    Logger.log('ยังมีการรัน autoAnalyzeSymbols อยู่ก่อนหน้า – ยกเลิกรอบนี้');
    return;
  }

  try {
    L(bypassCooldown === true
      ? '▶️ manualAnalyzeNow: วิเคราะห์จริง ข้าม AI cooldown; ถ้าผ่านจะบันทึกสัญญาณและแจ้งเตือนตามปกติ'
      : '▶️ เริ่ม autoAnalyzeSymbols');
    if (!lockAlreadyHeld) checkAllAlerts(true);
    const now = Date.now();

    const props   = PropertiesService.getScriptProperties();
    const symbols = Analyze_Symbol;
    const user    = Username;
    const allAlerts = getAlerts();

    // Cost guard: do not call the AI while any order for this configured user
    // is still active or under review. The 5-minute scheduler continues to
    // monitor the order through checkAllAlerts() and the lifecycle reducer.
    const openOrders = allAlerts.filter(a =>
      String(a.username || '').trim() === String(user || '').trim() &&
      ['Active', 'Review'].includes(String(a.status || '').trim())
    );
    if (openOrders.length > 0) {
      const blocked=typeof taproBlockedOrders_==='function'?taproBlockedOrders_(allAlerts,openOrders,user,now):[];
      try {if(typeof taproAuditRecord_==='function')taproAuditRecord_({username:user,outcome:'SKIP_ACTIVE_ORDER',source:bypassCooldown?'manual':'automatic',
        summary:'มีแผนเปิดหรือรอตรวจสอบ จึงข้ามการวิเคราะห์ใหม่',events:[{stage:'SCHEDULER',code:'SKIP_ACTIVE_ORDER',alertCount:openOrders.length,plans:blocked}]});}
      catch(_) {Logger.log('ANALYSIS_AUDIT_WRITE_FAILED');}
      L(`⏸️ ข้าม AI analysis: ${openOrders.length} รายการยังเปิด/รอตรวจสอบอยู่`);
      return;
    }

    if(typeof taproCommandPendingClose_==='function'&&taproCommandPendingClose_(user)) {
      taproRecordDecision_({username:user,outcome:'SKIP_CLOSE_SYNC',source:bypassCooldown?'manual':'automatic',
        events:[{stage:'SCHEDULER',code:'WAITING_CLOSE_COMMAND_DELIVERY'}]});
      L('⏸️ รอ Webhook ยืนยันรับคำสั่งปิดแผนเดิม ก่อนวิเคราะห์แผนใหม่');
      return;
    }
    // News skips (including manual runs) must not consume the AI slot.
    const newsReadySymbols = symbols.filter(symbol => {
      const news = taproNewsCheck_(symbol);
      if (news.canTrade) return true;
      const skipped = taproNewsSkipResult_(symbol, news);
      taproLogAutoSkip_(symbol, user, skipped.status, skipped.news);
      L(skipped.message); return false;
    });
    if (!newsReadySymbols.length) return;

    // Only claim the cheap market scan here; reserve AI immediately before its call.
    if (bypassCooldown !== true) {
      if (!taproClaimMarketScan_(props, now)) {
        const last = Number(props.getProperty('TAPRO_LAST_MARKET_SCAN_AT') || 0);
        const remaining=Math.ceil((last + TAPRO_MARKET_SCAN_INTERVAL_MINUTES*60000 - now) / 60000);
        try {if(typeof taproAuditRecord_==='function')taproAuditRecord_({username:user,outcome:'SCAN_COOLDOWN',source:'automatic',
          summary:'รอรอบตรวจกราฟ',events:[{stage:'SCHEDULER',code:'SCAN_COOLDOWN',remainingMinutes:remaining}]});}
        catch(_) {Logger.log('ANALYSIS_AUDIT_WRITE_FAILED');}
        L('⏳ รอบตรวจกราฟ: เหลือประมาณ ' + remaining + ' นาที');
        return;
      }
    } else {
      L('⚡ Manual run: เริ่มได้ทันทีโดยไม่เปลี่ยนเวลารอบอัตโนมัติ '+TAPRO_ANALYSIS_INTERVAL_MINUTES+' นาที');
    }

    L('⏰ Entry expiry managed by chronological lifecycle | User: ' + user);

    newsReadySymbols.forEach(symbol => {
      const tradeType = autoDetectTradeType(symbol);
      L(`📁 autoDetectTradeType(${symbol}) = ${tradeType}`);
      L(`\n🔍 === ${symbol} ===`);

      // ===== NEW: วิเคราะห์เทรนด์ 15m เป็น pre-filter =====
      let t15m = { trend: 'Neutral', strength: 0, ema20: null, ema50: null };
      try {
        if (typeof analyzeTrend15m === 'function') {
          t15m = analyzeTrend15m(symbol) || t15m;
        }
      } catch (e) {
        Logger.log(`analyzeTrend15m error on ${symbol}: ${e.message}`);
      }

      // บันทึกค่าไว้ใน ScriptProperties เพื่อให้ส่วนอื่นดึงใช้ได้
      try {
        props.setProperty(`T15M_${symbol.replace('/','')}`, JSON.stringify({
          at: new Date().toISOString(),
          trend: t15m.trend || 'Neutral',
          strength: Number(t15m.strength || 0),
          ema20: Number(t15m.ema20 || 0),
          ema50: Number(t15m.ema50 || 0),
          lockSide: (t15m.lockSide || 'none'),
          isStrong: Number(t15m.strength || 0) >= PRIMARY_TREND_STRONG
        }));
      } catch (e) { /* ignore */ }

      const primaryTrend = getPrimaryTrendBias(symbol);
      L(`🧭 HTF Trend=${primaryTrend.trend} (strength=${primaryTrend.strength})`);

      // 1) HTF อ่อนมาก / ไม่มี bias ชัด → ไม่คุ้มเรียก LLM
      if (primaryTrend.trend === 'Neutral' && primaryTrend.strength < PRIMARY_TREND_WEAK_SKIP) {
        L(`⚠️ HTF trend อ่อน/Neutral — วิเคราะห์ต่อแบบ Neutral bias`);
        // ไม่ return แล้ว ให้ผ่านต่อไป
      }

      // 2) strong trend = เปิด lock side ไว้ให้ downstream ใช้
      if (primaryTrend.isStrong) {
        L(`🧭 HTF strong bias → prefer ${primaryTrend.lockSide.toUpperCase()} setups; counter-trend needs stronger confluence`);
      }


//      // เกณฑ์กรองเบื้องต้น (ปรับได้ตามสไตล์ของคุณ)
//      const WEAK_THRESHOLD = 7; // 5–20 ได้
//      const TOO_WEAK = (t1h.trend === 'Neutral' && t1h.strength < WEAK_THRESHOLD) ||
//                       (typeof t1h.strength === 'number' && t1h.strength < 3);
//      if (TOO_WEAK) {
//        L('⏸️ Skip – 1H trend อ่อน/ไร้ทิศทาง (ไม่คุ้มเรียก LLM)');
//        return;
//      }
//      // ===== END pre-filter =====

      const activeAlerts = allAlerts.filter(a =>
        a.symbol === symbol &&
        ['Active', 'Review'].includes(a.status) &&
        a.username === user
      );

      L(`📊 Active Alerts: ${activeAlerts.length}`);

      if (activeAlerts.length > 0) {
        taproLogAutoSkip_(symbol, user, 'SKIP_ACTIVE_ORDER', {
          runIds: [...new Set(activeAlerts.map(a => a.runId))],
          hasFilledEntry: activeAlerts.some(a => hasEntryTriggered(a.runId, symbol)),
          needsReview: activeAlerts.some(a => a.status === 'Review')
        });
        L('⌛ ' + symbol + ' has an Active/Review order; no overlapping setup.');
        return;
      }

      L(`🔎 วิเคราะห์ ${symbol} ด้วย LLM`);
      const res = processAnalysisWithDetailedLog(
        tradeType, symbol, user, AUTO_AI_MODEL, null, {automaticAiReservation:bypassCooldown !== true,source:bypassCooldown?'manual':'automatic'}
      );

      if (res.skipped && res.status === 'NO_TRADE') {
        L(`⏸️ จบรอบปกติ — ไม่มีสัญญาณใหม่สำหรับ ${symbol}`);
      } else if (res.skipped && res.status === 'AI_COOLDOWN') {
        L(`⏳ จบรอบตรวจกราฟ — รอ AI cooldown`);
      } else if (res.skipped && ['SKIP_NEWS','NEWS_DATA_UNAVAILABLE','DATA_STALE'].includes(res.status)) {
        L(res.message);
      } else if (res.success) {
        L(`✅ สำเร็จ`);
      } else {
        L(`❌ ล้มเหลว – ${res.message}`);
      }
    });

  } catch (err) {
    L(`💥 autoAnalyzeSymbols Error: ${err.message}`);
    taproLogAutoSkip_('', Username, 'SCHEDULER_ERROR', { code: 'AUTO_ANALYSIS_EXCEPTION' });
    Logger.log(err.stack);
  } finally {
    if (!lockAlreadyHeld) lock.releaseLock();
    try { if (!lockAlreadyHeld) taproLifecycleFlush_(); } finally { flushLogBuffer(); }
  }
}

/* ---------- Default fallback (กันพัง) ---------- */
const DEFAULT_CONTEXT_LIMIT = 4096; // อย่าให้ต่ำกว่านี้ ไม่งั้น max_tokens จะเพี้ยน

function normalizeModelId(modelId) {
  const m = String(modelId || '').trim();
  if (!m) return '';

  if (/^opencode-go\//i.test(m)) return m;

  if (/^qwen/i.test(m) && !m.includes('/')) return `qwen/${m}`;

  if (/^minimax\//i.test(m)) return m.replace(/^minimax\//i, 'minimax/');
  if (/^(MiniMax-|M2-her)/i.test(m)) return m;

  return m;
}

function candidateModelKeys(modelId) {
  const m0 = normalizeModelId(modelId);
  if (!m0) return [];

  const out = new Set();
  out.add(m0);

  if (/^opencode-go\//i.test(m0)) {
    out.add(m0.replace(/^opencode-go\//i, ''));
  }

  if (m0.startsWith('qwen/')) out.add(m0.replace(/^qwen\//i, ''));
  else if (/^qwen/i.test(m0)) out.add(`qwen/${m0}`);

  const noThinking = m0.replace(/:thinking$/i, '');
  if (noThinking !== m0) {
    out.add(noThinking);
    if (noThinking.startsWith('qwen/')) out.add(noThinking.replace(/^qwen\//i, ''));
  } else {
    out.add(`${m0}:thinking`);
    if (m0.startsWith('qwen/')) out.add(`${m0.replace(/^qwen\//i, '')}:thinking`);
  }

  if (/^minimax\//i.test(m0)) {
    out.add(m0.replace(/^minimax\//i, ''));
  } else if (/^(MiniMax-|M2-her)/i.test(m0)) {
    out.add(`minimax/${m0}`);
  }

  return Array.from(out).filter(Boolean);
}

function resolveModelPricing(modelId) {
  const keys = candidateModelKeys(modelId);

  for (const k of keys) {
    if (MODEL_PRICING && MODEL_PRICING[k]) {
      return { ...MODEL_PRICING[k], _key: k };
    }
  }

  const raw = String(modelId || '').toLowerCase();

  // fallback Qwen
  if (raw.includes('qwen')) {
    if (raw.includes('turbo') && MODEL_PRICING['qwen-turbo']) {
      return { ...MODEL_PRICING['qwen-turbo'], _key: 'qwen-turbo(fallback)' };
    }
    if (raw.includes('plus') && MODEL_PRICING['qwen-plus']) {
      return { ...MODEL_PRICING['qwen-plus'], _key: 'qwen-plus(fallback)' };
    }
    if (MODEL_PRICING['qwen-max']) {
      return { ...MODEL_PRICING['qwen-max'], _key: 'qwen-max(fallback)' };
    }
  }

  // fallback MiniMax
  if (raw.includes('minimax') || raw.includes('m2-her')) {
    if (raw.includes('highspeed') && MODEL_PRICING['MiniMax-M2.7-highspeed']) {
      return { ...MODEL_PRICING['MiniMax-M2.7-highspeed'], _key: 'MiniMax-M2.7-highspeed(fallback)' };
    }
    if (raw.includes('m2.5') && MODEL_PRICING['MiniMax-M2.5']) {
      return { ...MODEL_PRICING['MiniMax-M2.5'], _key: 'MiniMax-M2.5(fallback)' };
    }
    if (raw.includes('m2-her') && MODEL_PRICING['M2-her']) {
      return { ...MODEL_PRICING['M2-her'], _key: 'M2-her(fallback)' };
    }
    if (MODEL_PRICING['MiniMax-M2.7']) {
      return { ...MODEL_PRICING['MiniMax-M2.7'], _key: 'MiniMax-M2.7(fallback)' };
    }
  }

  return { ...DEFAULT_MODEL_PRICING, _key: 'default(fallback)' };
}

function resolveModelContextLimit(modelId) {
  const keys = candidateModelKeys(modelId);

  for (const k of keys) {
    if (MODEL_CONTEXT_LIMIT && MODEL_CONTEXT_LIMIT[k]) {
      return { limit: Number(MODEL_CONTEXT_LIMIT[k]), _key: k };
    }
  }

  const raw = String(modelId || '').toLowerCase();

  // fallback Qwen
  if (raw.includes('qwen')) {
    if (raw.includes('max')) return { limit: 30000, _key: 'qwen-max(fallback)' };
    if (raw.includes('plus') || raw.includes('turbo')) {
      return { limit: 128000, _key: 'qwen-plus/turbo(fallback)' };
    }
    return { limit: 30000, _key: 'qwen(fallback)' };
  }

  // fallback MiniMax
  if (raw.includes('minimax') || raw.includes('m2-her')) {
    if (raw.includes('m2-her')) return { limit: 64000, _key: 'M2-her(fallback)' };
    return { limit: 204800, _key: 'MiniMax(fallback)' };
  }

  return { limit: DEFAULT_CONTEXT_LIMIT, _key: 'default(fallback)' };
}

function cancelAllOpenAlertsPreEntryOnly() {
  return taproMonitorLifecycle_(false, true);
}

/**
 * ฟังก์ชันช่วยตรวจสอบอายุของ Entry ที่ยัง Active
 * แก้ไขให้ทำงานถูกต้องมากขึ้น
 */
function getActiveEntryAgeMs(symbol, username) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  let newest = null;

  for (let i = 1; i < rows.length; i++) {
    const [, , sym, , , , status, , alertType, usr, createdAt] = rows[i];

    if (
      String(sym).trim() === String(symbol).trim() &&
      String(alertType).trim() === 'Entry' &&
      String(status).trim() === 'Active' &&
      String(usr || '').trim() === String(username).trim()
    ) {
      let ts;
      if (createdAt instanceof Date) {
        ts = createdAt.getTime();
      } else if (createdAt) {
        ts = new Date(createdAt).getTime();
      } else {
        continue; // ข้ามถ้าไม่มีข้อมูลเวลา
      }
      
      if (!isNaN(ts) && (newest === null || ts > newest)) {
        newest = ts;
      }
    }
  }

  return newest !== null ? (Date.now() - newest) : null;
}

/************************************************************
 * NEW: คำนวณเวลา timeout แบบแปรผันตาม ATR/ADR
 *      – คืนค่าเป็น millisecond
 *      – fallback = 90 min ถ้าหา ATR ไม่ได้
 ************************************************************/
function getOrderTimeoutMs(symbol, tradeType = 'daytrade') {
  const atr = getAdaptiveATR(symbol, tradeType, 14, 10);
  const price = getCurrentPrice(symbol);

  if (!atr || !price) return 90 * 60 * 1000; // fallback 90 นาที

  const volPct = atr / price; // relative volatility
  const tfMinutes =
    tradeType === 'scalping'   ? 5  :
    tradeType === 'swingtrade' ? 60 : 15;

  let candlesToWait =
    tradeType === 'scalping'   ? 10 :
    tradeType === 'swingtrade' ? 12 : 8;

  // ตลาดนิ่ง รอนานขึ้น / ตลาดแรง รอสั้นลง
  if (volPct < 0.0015) candlesToWait += 4;
  if (volPct > 0.0040) candlesToWait -= 2;

  const minutes = Math.max(45, Math.min(180, candlesToWait * tfMinutes));
  return Math.round(minutes * 60 * 1000);
}

function getSafeMaxTokens(modelId) {
  const ctx = resolveModelContextLimit(modelId);
  let limit = Number(ctx.limit || DEFAULT_CONTEXT_LIMIT);
  const raw = String(modelId || '').trim().toLowerCase();

  if (
    raw.indexOf('google/gemini-') === 0 &&
    raw.indexOf('flash') >= 0
  ) {
    limit = Math.max(limit, 8192);
  }

  const buffer = Math.min(3000, Math.floor(limit * 0.2));
  let safe = Math.max(512, limit - buffer);
  // A context window is not an output/reasoning budget for this Pro workload.
  if (typeof taproIsGpt61SolPro_ === 'function' && taproIsGpt61SolPro_(modelId, OPENROUTER_URL)) {
    const profile = taproGpt61SolProProfile_();
    safe = Math.min(safe, profile.maxTokens, profile.maxOutputTokens);
  }

  Logger.log(
    `🧠 getSafeMaxTokens(${modelId} → ${ctx._key}) limit=${limit}, safe=${safe}`
  );

  return safe;
}
function activatePendingTPMostIfReady() {
  try {
    const sheet = getSheet();
    const rows  = sheet.getDataRange().getValues();
    const props = PropertiesService.getScriptProperties();
    let activated = 0;

    for (let i = 1; i < rows.length; i++) {
      const [
        id, type, symbol, targetPrice, message, condition,
        status, runId, alertType, username, createdAt
      ] = rows[i];

      if (alertType !== 'TPMost' || status !== 'Pending') continue;

      const key   = getTPMostCounterKey(runId, symbol);
      let   count = parseInt(props.getProperty(key) || '0', 10);
      count += 1;                         // นับรอบการเช็คครั้งนี้
      props.setProperty(key, String(count));

      const createdMs = (createdAt instanceof Date)
        ? createdAt.getTime()
        : new Date(createdAt).getTime();

      const ageOk   = !isNaN(createdMs) && (Date.now() - createdMs) >= TPMOST_DELAY_MS;
      const countOk = count >= TPMOST_CHECK_LIMIT;

      if (ageOk || countOk) {
        sheet.getRange(i + 1, 7).setValue('Active');    // คอลัมน์ G = Status
        sheet.getRange(i + 1, taproLifecycleColumns_(sheet).ActivatedAt + 1).setValue(new Date());
        props.deleteProperty(key);                      // เคลียร์ตัวนับ
        activated++;
        L(`✅ TPMost Activated (RunID=${runId}, ${symbol}) by ${ageOk ? 'time' : 'counter'}`);
      }
    }
    if (activated > 0) L(`⚙️ Activated ${activated} TPMost (Pending→Active).`);
  } catch (err) {
    Logger.log(`activatePendingTPMostIfReady error: ${err.message}`);
  }
}

function didPriceTouchCondition(condition, targetPrice, candle, tolerance) {
  if (!candle) return false;

  const high = Number(candle.h);
  const low  = Number(candle.l);
  const tgt  = Number(targetPrice);
  const tol  = Number(tolerance || 0);

  if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(tgt)) {
    return false;
  }

  if (condition === 'greater') {
    return high >= (tgt - tol);
  }

  if (condition === 'less') {
    return low <= (tgt + tol);
  }

  return false;
}

function scanTouchOnCandles(condition, targetPrice, candles, tolerance, notBeforeTs = null) {
  if (!Array.isArray(candles) || candles.length === 0) return null;

  const ordered = candles.slice().sort((a, b) => Number(a.t || 0) - Number(b.t || 0)); // เก่า → ใหม่
  for (let i = 0; i < ordered.length; i++) {
    const candleTs = normalizeTsSec(ordered[i]?.t);
    if (notBeforeTs && (!candleTs || candleTs < notBeforeTs)) continue;
    if (didPriceTouchCondition(condition, targetPrice, ordered[i], tolerance)) {
      return ordered[i];
    }
  }
  return null;
}

function taproDateToTsSec_(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) return Math.floor(value.getTime() / 1000);
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : null;
}

function taproAlertNotBeforeTs_(row, alertType, nowTs = null) {
  const createdTs = taproDateToTsSec_(row && row[10]);
  if (alertType === 'Entry') return createdTs;
  const activatedTs = taproDateToTsSec_(row && row[12]);
  return activatedTs || nowTs || Math.floor(Date.now() / 1000);
}

function taproTouchOrder_(entryAlert, tp1Alert, candles, tolerance) {
  if (!entryAlert || !tp1Alert) return 'UNKNOWN';
  const startTs = taproDateToTsSec_(entryAlert.createdAt);
  if (!startTs) return 'UNKNOWN';
  const entryTouch = scanTouchOnCandles(entryAlert.condition, Number(entryAlert.price), candles, tolerance, startTs);
  const tpTouch = scanTouchOnCandles(tp1Alert.condition, Number(tp1Alert.price), candles, tolerance, startTs);
  if (!tpTouch) return entryTouch ? 'ENTRY_FIRST' : 'NONE';
  if (!entryTouch) return 'TARGET_FIRST';
  const entryTs = normalizeTsSec(entryTouch.t), tpTs = normalizeTsSec(tpTouch.t);
  if (entryTs === tpTs) return 'AMBIGUOUS';
  return tpTs < entryTs ? 'TARGET_FIRST' : 'ENTRY_FIRST';
}

function taproResolveTriggerBatch_(events) {
  const groups = {};
  (events || []).forEach(event => {
    const key = String(event.runId || '');
    if (!groups[key]) groups[key] = [];
    groups[key].push(event);
  });
  const accepted = [], ambiguous = [];
  Object.keys(groups).forEach(runId => {
    const list = groups[runId];
    const byTs = {};
    list.forEach(event => {
      const ts = normalizeTsSec(event.triggerTs) || 0;
      if (!byTs[ts]) byTs[ts] = [];
      byTs[ts].push(event);
    });
    const collision = Object.keys(byTs).map(key => byTs[key]).find(items => {
      const types = items.map(item => item.alertType);
      return (types.includes('Entry') && types.some(type => type !== 'Entry')) ||
        (types.includes('SL') && types.some(type => /^TP/.test(type)));
    });
    if (collision) ambiguous.push({runId,events:list,triggerTs:collision[0].triggerTs});
    else accepted.push(...list);
  });
  return { accepted, ambiguous };
}

function normalizeTsSec(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return null;

  // รองรับทั้ง sec / ms
  return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

function sortCandlesNewestFirst(candles) {
  if (!Array.isArray(candles)) return [];
  return candles
    .filter(c => c && Number.isFinite(Number(c.t)))
    .slice()
    .sort((a, b) => Number(b.t) - Number(a.t));
}

function isFreshEnough(tf, tsInput) {
  const maxAgeMinutes = {
    '1m': 4,
    '5m': 12,
    '15m': 25,
    '30m': 45,
    '1h': 80,
    '4h': 280,
    '1d': 1560
  };

  const tsSec = normalizeTsSec(tsInput);
  if (!tsSec) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  const ageSec = nowSec - tsSec;

  if (ageSec < 0) return false;
  return ageSec <= ((maxAgeMinutes[tf] || 60) * 60);
}

function getLatest5mCandleSafe(symbol) {
  try {
    let data = null;

    if (typeof getForexDataCached === 'function') {
      data = getForexDataCached(symbol, '5m');
    }
    if (!data && typeof getForexData === 'function') {
      data = getForexData(symbol, '5m');
    }

    const candles = sortCandlesNewestFirst(data && data.candles ? data.candles : []);
    return candles.length ? candles[0] : null;
  } catch (e) {
    Logger.log(`getLatest5mCandleSafe error (${symbol}): ${e.message}`);
    return null;
  }
}

function getRecent1mCandlesSafe(symbol, limit) {
  try {
    let data = null;

    if (typeof getForexDataCached === 'function') {
      data = getForexDataCached(symbol, '1m');
    }
    if (!data && typeof getForexData === 'function') {
      data = getForexData(symbol, '1m');
    }

    const candles = sortCandlesNewestFirst(data && data.candles ? data.candles : []);
    return candles.slice(0, limit || 8);
  } catch (e) {
    Logger.log(`getRecent1mCandlesSafe error (${symbol}): ${e.message}`);
    return [];
  }
}

function getTriggerProbe(symbol) {
  const candle5 = getLatest5mCandleSafe(symbol);
  const priceNow = getCurrentPrice(symbol);

  const candles1m = getRecent1mCandlesSafe(symbol, 8);

  const candle5Ts = candle5 ? normalizeTsSec(candle5.t) : null;
  const candle1Ts = candles1m.length ? normalizeTsSec(candles1m[0].t) : null;

  const candle5Fresh = !!(candle5Ts && isFreshEnough('5m', candle5Ts));
  const candles1mFresh = !!(candle1Ts && isFreshEnough('1m', candle1Ts));

  Logger.log(
    `[Probe] ${symbol} | spot=${priceNow} | ` +
    `5m_ts=${candle5Ts || 'N/A'} fresh=${candle5Fresh} | ` +
    `1m_ts=${candle1Ts || 'N/A'} fresh=${candles1mFresh}`
  );

  return {
    spot: priceNow,
    candle5: candle5,
    candle5Fresh: candle5Fresh,
    candles1m: candles1m,
    candles1mFresh: candles1mFresh
  };
}

/**
 * ส่ง Order-Summary ไป Slack ในรูปแบบ Block UI
 * (ดึงเฉพาะ Alert ที่ทำให้ออเดอร์จบ – เหมือนเดิม)
 */
function sendTriggeredAlertsToSlack(alerts) {
  if (!alerts || alerts.length === 0) return;

  // 1) กรองเฉพาะกลุ่มที่ออร์เดอร์จบแล้ว (ตรรกะเดิมของคุณ)
  const alertsToNotify = alerts.filter(alert => {
    const { runId, symbol, alertType } = alert;
    const hasActive = hasActiveAlertsInGroup(runId, symbol);
    const isEnding  = ['SL','TPMost'].includes(alertType) ||
                      (alertType === 'TP1' && !hasTp2OrTp3InGroup(runId, symbol)) ||
                      (alertType === 'TP2' && !hasTp3InGroup(runId, symbol))    ||
                      (alertType === 'TP3');
    return !hasActive && isEnding;
  });

  // 2) deduplicate ตาม runId+symbol
  const unique = {};
  alertsToNotify.forEach(a => unique[`${a.runId}_${a.symbol}`] = a);
  const list = Object.values(unique);
  if (list.length === 0) return;

  // 3) สร้าง Block สำหรับแต่ละออร์เดอร์
  const blocks = [];
  blocks.push({
    type : 'header',
    text : { type : 'plain_text', text : '📊 Order Summary', emoji : true }
  });
  blocks.push({ type : 'divider' });

  list.forEach(a => {
    const order = generateOrderSummary(a.runId, a.symbol);
    const icon  = getOrderSummaryIcon(order.result);      // ไอคอนเดิม
    const color = getOrderResultColor(order.result);      // ฟังก์ชันในไฟล์เดิมคุณ

    blocks.push({
      type : 'section',
      text : {
        type : 'mrkdwn',
        text : `${icon} *${a.symbol}*  \`${order.result}\`\n` +
               `*User:* ${a.username}\n` +
               `*Alert:* ${a.alertType}\n` +
               `*Summary:* ${order.message}`
      },
      accessory : {
        type  : 'image',
        image_url : `https://dummyimage.com/40x40/${color.replace('#','')}/ffffff&text=${icon}`,
        alt_text  : order.result
      }
    });
    blocks.push({ type : 'divider' });
  });

  // 4) ส่งเข้า Slack
  const webhook = PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL') || '';
  UrlFetchApp.fetch(webhook, {
    method      : 'post',
    contentType : 'application/json',
    payload     : JSON.stringify({ text : 'Order summary', blocks }),
    muteHttpExceptions : true
  });

  // 5) ส่งเข้า LINE OA ครั้งเดียวต่อ Order (คงตรรกะเดิม)
  list.forEach(alert => {
    const orderSummary = generateOrderSummary(alert.runId, alert.symbol);
    sendOrderSummaryToLineOA(orderSummary, alert);
  });
}

function hasActiveAlertsInGroup(runId, symbol) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = String(rows[i][7]).trim();
    const currentSymbol = String(rows[i][2]).trim();
    const status = String(rows[i][6]).trim();

    if (currentRunId === String(runId).trim() && 
        currentSymbol === String(symbol).trim() && 
        ['Active', 'Review'].includes(status)) {
      return true;
    }
  }
  return false;
}

/************************************************************
 * REPLACE: hasTp2OrTp3InGroup(runId, symbol)
 * ในระบบหลัก Entry/SL/TP1 ให้ถือว่า TP2/TP3 เป็น compatibility field
 ************************************************************/
function hasTp2OrTp3InGroup(runId, symbol) {
  if (isPrimaryTP1Mode()) return false;

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = String(rows[i][7]).trim();
    const currentSymbol = String(rows[i][2]).trim();
    const alertType = String(rows[i][8] || '').trim();
    const status = String(rows[i][6] || '').trim();

    if (currentRunId === String(runId).trim() &&
        currentSymbol === String(symbol).trim() &&
        (alertType === 'TP2' || alertType === 'TP3') &&
        status !== 'Cancelled') {
      return true;
    }
  }

  return false;
}

/************************************************************
 * REPLACE: hasTp3InGroup(runId, symbol)
 * ในระบบหลัก Entry/SL/TP1 ให้ถือว่า TP3 ไม่ใช่เป้าหมายจริง
 ************************************************************/
function hasTp3InGroup(runId, symbol) {
  if (isPrimaryTP1Mode()) return false;

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = String(rows[i][7]).trim();
    const currentSymbol = String(rows[i][2]).trim();
    const alertType = String(rows[i][8] || '').trim();
    const status = String(rows[i][6] || '').trim();

    if (currentRunId === String(runId).trim() &&
        currentSymbol === String(symbol).trim() &&
        alertType === 'TP3' &&
        status !== 'Cancelled') {
      return true;
    }
  }

  return false;
}

/************************************************************
 * REPLACE: generateOrderSummary(runId, symbol)
 * ระบบหลักนับผลที่ Entry / SL / TP1
 ************************************************************/
function generateOrderSummary(runId, symbol) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  const groupAlerts = [];

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = String(rows[i][7]).trim();
    const currentSymbol = String(rows[i][2]).trim();

    if (currentRunId === String(runId).trim() &&
        currentSymbol === String(symbol).trim()) {
      groupAlerts.push({
        alertType: rows[i][8],
        status: rows[i][6],
        targetPrice: rows[i][3]
      });
    }
  }

  const triggeredAlerts = groupAlerts.filter(a => a.status === 'Triggered');
  const triggeredTypes = triggeredAlerts.map(a => a.alertType);

  const hasEntry = triggeredTypes.includes('Entry');
  const hasSL = triggeredTypes.includes('SL');
  const hasTP1 = triggeredTypes.includes('TP1');
  const hasTP2 = triggeredTypes.includes('TP2');
  const hasTP3 = triggeredTypes.includes('TP3');
  const hasTPMost = triggeredTypes.includes('TPMost');

  let result, message;

  if (groupAlerts.some(a => a.status === 'Closed')) {
    result = 'REVIEW';
    message = 'แผนสิ้นสุดแล้ว แต่แยกผล TP/SL จากแท่งเทียนไม่ได้ — ไม่นับชนะหรือแพ้';
  }
  else if (groupAlerts.some(a => a.status === 'Review')) {
    result = 'REVIEW';
    message = 'ต้องตรวจสอบลำดับราคา — ยังไม่สรุปเป็นชนะ แพ้ หรือหมดอายุ';
  }
  else if (hasTPMost && !hasEntry) {
    result = 'ตกรถ';
    message = 'ตกรถครับ! (ราคาถึง TP Most ก่อนเข้าออเดอร์)';
  }
  else if (isPrimaryTP1Mode()) {
    if (hasEntry && hasTP1) {
      result = 'TP1';
      message = 'order นี้ TP1';
    }
    else if (hasEntry && hasTPMost) {
      result = 'TP1';
      message = 'order นี้ TP1';
    }
    else if (hasEntry && hasSL) {
      result = 'SL';
      message = 'order นี้คือ SL';
    }
    else {
      result = 'Unknown';
      message = `Triggered: ${triggeredTypes.join(', ')}`;
    }
  }
  else {
    if (hasEntry && hasTPMost) {
      result = 'TPMost';
      message = 'order นี้ TPMost';
    }
    else if (hasEntry && hasTP1 && hasTP2 && hasTP3 && hasSL && !hasTPMost) {
      result = 'TP3';
      message = 'order นี้ TP3';
    }
    else if (hasEntry && hasTP1 && hasTP2 && hasSL && !hasTPMost) {
      result = 'TP2';
      message = 'order นี้ TP2';
    }
    else if (hasEntry && hasTP1 && hasSL && !hasTPMost) {
      result = 'TP1';
      message = 'order นี้ TP1';
    }
    else if (hasEntry && hasSL && !hasTP1 && !hasTP2 && !hasTP3 && !hasTPMost) {
      result = 'SL';
      message = 'order นี้คือ SL';
    }
    else {
      result = 'Unknown';
      message = `Triggered: ${triggeredTypes.join(', ')}`;
    }
  }

  return { result, message, triggeredTypes };
}

/**
 * เลือกไอคอนตามผลลัพธ์ Order
 */
function getOrderSummaryIcon(result) {
  switch(result) {
    case "TPMost": return "🎯";
    case "TP3": return "🟣";
    case "TP2": return "🟠";
    case "TP1": return "🟡";
    case "SL": return "🔴";
    case "ตกรถ": return "🚫";
    default: return "⚪";
  }
}

function getLineAccessTokenForToday() {
  try {
    const props = PropertiesService.getScriptProperties();
    const day = parseInt(Utilities.formatDate(new Date(), 'Asia/Bangkok', 'd'), 10);

    let key = 'LINE_CHANNEL_ACCESS_TOKEN_1';
    if (day >= 11 && day <= 20) key = 'LINE_CHANNEL_ACCESS_TOKEN_2';
    else if (day >= 21)         key = 'LINE_CHANNEL_ACCESS_TOKEN_3';

    let token = props.getProperty(key);

    // Fallback ถ้า key หลักยังไม่ถูกตั้งค่า → ไหลไปตัวที่มีอยู่
    if (!token) {
      const candidates = [
        'LINE_CHANNEL_ACCESS_TOKEN_1',
        'LINE_CHANNEL_ACCESS_TOKEN_2',
        'LINE_CHANNEL_ACCESS_TOKEN_3'
      ];
      for (const k of candidates) {
        const t = props.getProperty(k);
        if (t) { token = t; key = k; break; }
      }
    }

    return { token, key, day };
  } catch (err) {
    Logger.log('❌ getLineAccessTokenForToday error: ' + err.message);
    return { token: null, key: null, day: null };
  }
}

/**
 * ส่งสรุป Order ไปยัง LINE OA
 */
function sendOrderSummaryToLineOA(orderSummary, alertData) {
  // ✅ กันพลาด: ถ้าเป็น "ตกรถ" ไม่ต้องส่งเข้า LINE
  if (orderSummary && String(orderSummary.result).trim() === 'ตกรถ') {
    Logger.log('↩️ Skip LINE push (ตกรถ) — keep Slack only.');
    return;
  }

  const LINE_USER_ID = PropertiesService.getScriptProperties().getProperty('LINE_USER_ID');

  // เลือก TOKEN ตามวันที่ (1–10 → _1, 11–20 → _2, 21–31 → _3)
  const tokenInfo = getLineAccessTokenForToday();
  const LINE_CHANNEL_ACCESS_TOKEN = tokenInfo.token;

  if (!LINE_CHANNEL_ACCESS_TOKEN || !LINE_USER_ID) {
    Logger.log('❌ LINE credentials ไม่ได้ตั้งค่า (token/userId ว่าง)');
    return;
  }

  // ตรวจสอบข้อมูลที่จำเป็น
  if (!orderSummary || !alertData || !alertData.symbol) {
    Logger.log('❌ ข้อมูลไม่ครบสำหรับส่ง Order Summary');
    return;
  }

  // ดึงราคาปัจจุบันใหม่ (เพื่อแสดงผล)
  const currentPrice = getCurrentPrice(alertData.symbol);
  const displayPrice = currentPrice !== null ? formatDecimal(alertData.symbol, currentPrice) : 'N/A';

  const icon = getOrderSummaryIcon(orderSummary.result);
  const resultColor = getOrderResultColor(orderSummary.result);
  const currentTime = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });

  const flexMessage = {
    type: "flex",
    altText: `📊 Order Summary: ${alertData.symbol} - ${orderSummary.result}`,
    contents: {
      type: "bubble",
      size: "kilo",
      header: {
        type: "box",
        layout: "vertical",
        contents: [
          { type: "text", text: "📊 ORDER SUMMARY", weight: "bold", color: "#ffffff", size: "lg", align: "center" }
        ],
        backgroundColor: "#1f2937",
        paddingAll: "15px"
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: icon, size: "xxl", flex: 1, align: "center" },
              {
                type: "box",
                layout: "vertical",
                contents: [
                  { type: "text", text: orderSummary.result, weight: "bold", size: "xl", color: resultColor, align: "center" },
                  { type: "text", text: alertData.symbol, size: "md", color: "#6b7280", align: "center" }
                ],
                flex: 3
              }
            ],
            paddingBottom: "15px"
          },
          { type: "separator", margin: "md" },
          {
            type: "box",
            layout: "vertical",
            contents: [
              {
                type: "box", layout: "horizontal", contents: [
                  { type: "text", text: "📈 Symbol:", size: "sm", color: "#374151", flex: 2, weight: "bold" },
                  { type: "text", text: alertData.symbol, size: "sm", color: "#1f2937", flex: 3, align: "end", weight: "bold" }
                ], margin: "md"
              },
              {
                type: "box", layout: "horizontal", contents: [
                  { type: "text", text: "🎯 Result:", size: "sm", color: "#374151", flex: 2, weight: "bold" },
                  { type: "text", text: orderSummary.result, size: "sm", color: resultColor, flex: 3, align: "end", weight: "bold" }
                ], margin: "sm"
              },
              {
                type: "box", layout: "horizontal", contents: [
                  { type: "text", text: "👤 User:", size: "sm", color: "#374151", flex: 2, weight: "bold" },
                  { type: "text", text: alertData.username || "N/A", size: "sm", color: "#1f2937", flex: 3, align: "end" }
                ], margin: "sm"
              },
              {
                type: "box", layout: "horizontal", contents: [
                  { type: "text", text: "🔢 Run ID:", size: "sm", color: "#374151", flex: 2, weight: "bold" },
                  { type: "text", text: String(alertData.runId).substring(0, 12) + "...", size: "xs", color: "#6b7280", flex: 3, align: "end" }
                ], margin: "sm"
              }
            ]
          },
          { type: "separator", margin: "md" },
          {
            type: "box",
            layout: "vertical",
            contents: [
              { type: "text", text: "💬 Details:", size: "sm", color: "#374151", weight: "bold", margin: "md" },
              { type: "text", text: orderSummary.message, size: "sm", color: "#1f2937", wrap: true, margin: "xs" }
            ]
          }
        ],
        paddingAll: "20px"
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          { type: "text", text: `⏰ ${currentTime}`, size: "xs", color: "#9ca3af", align: "center" }
        ],
        backgroundColor: "#f9fafb",
        paddingAll: "10px"
      }
    }
  };

  const payload = { to: LINE_USER_ID, messages: [flexMessage] };
  const options = {
    method: 'post',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${LINE_CHANNEL_ACCESS_TOKEN}` },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', options);
    Logger.log(`✅ LINE Order Summary sent via ${tokenInfo.key} (day ${tokenInfo.day}): ${response.getContentText()}`);
  } catch (error) {
    Logger.log('❌ Error sending order summary to LINE: ' + error.message);
  }
}

/************************************************************
 * User Management Functions
 ************************************************************/

function getUsersSheet() {
  const sheetName = "Users";
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.appendRow(["Username", "PasswordHash", "DisplayName", "Status"]);
  } else {
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    let needUpdate = false;
    const requiredCols = ["Username","PasswordHash","DisplayName","Status"];
    requiredCols.forEach(rc => {
      if (!headers.includes(rc)) {
        sheet.getRange(1, sheet.getLastColumn() + 1).setValue(rc);
        needUpdate = true;
      }
    });

    if (needUpdate) {
      Logger.log("เพิ่มคอลัมน์ในชีท Users ตามความจำเป็น เรียบร้อยแล้ว.");
    }
  }

  return sheet;
}

function hashPassword(password) {
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password);
  return hash.map(b => ('00' + (b & 0xFF).toString(16)).slice(-2)).join('');
}

function registerUser(username, password, displayName, lineOAUserId, channelAccessToken) {
  if (!username || !password || !displayName) {
    return { success: false, message: 'กรุณากรอกข้อมูลให้ครบ.' };
  }

  const usersSheet = getUsersSheet();
  const data = usersSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0].toLowerCase() === username.toLowerCase()) {
      return { success: false, message: 'มีผู้ใช้นี้ในระบบแล้ว.' };
    }
  }

  const passwordHash = hashPassword(password);
  // ★ เพิ่มการบันทึกข้อมูลใหม่
  usersSheet.appendRow([username, passwordHash, displayName, "Pending", lineOAUserId || '', channelAccessToken || '']);

  const webAppUrl = getWebAppUrl();
  const approvalLink = `${webAppUrl}?action=approve&username=${encodeURIComponent(username)}`;

  MailApp.sendEmail({
    to: ADMIN_EMAIL,
    subject: `มีผู้ใช้สมัครใหม่: ${username}`,
    htmlBody: `
      <p>มีผู้ใช้ใหม่ลงทะเบียนในระบบ:</p>
      <ul>
        <li>Username: ${username}</li>
        <li>Display Name: ${displayName}</li>
        <li>LineOA UserID: ${lineOAUserId || 'N/A'}</li>
      </ul>
      <p>กรุณา <a href="${approvalLink}">คลิกที่นี่</a> เพื่ออนุมัติผู้ใช้นี้.</p>
    `
  });

  return { success: true, message: 'สมัครสมาชิกสำเร็จ (รอ Admin อนุมัติ)' };
}

function loginUser(username, password) {
  if (!username || !password) {
    return { success: false, message: 'กรุณากรอกข้อมูลให้ครบ.' };
  }

  const usersSheet = getUsersSheet();
  const data = usersSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0].toLowerCase() === username.toLowerCase()) {
      const status = data[i][3];
      if (status !== "Approved") {
        return { success: false, message: 'ผู้ใช้ยังไม่ได้รับการอนุมัติจาก Admin.' };
      }

      const passwordHash = hashPassword(password);
      if (data[i][1] === passwordHash) {
        const displayName = data[i][2];
        return { success: true, message: 'เข้าสู่ระบบสำเร็จ', displayName };
      } else {
        return { success: false, message: 'รหัสผ่านไม่ถูกต้อง.' };
      }
    }
  }

  return { success: false, message: 'ไม่พบผู้ใช้ที่มีชื่อดังกล่าว.' };
}

function approveUser(username) {
  if (!username) {
    return { success: false, message: 'ไม่พบชื่อผู้ใช้ที่ต้องการอนุมัติ.' };
  }

  const usersSheet = getUsersSheet();
  const data = usersSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0].toLowerCase() === username.toLowerCase()) {
      if (data[i][3] === "Approved") {
        return { success: false, message: 'ผู้ใช้นี้ได้รับการอนุมัติแล้ว.' };
      }
      usersSheet.getRange(i + 1, 4).setValue("Approved");
      return { success: true, message: `ผู้ใช้ ${username} ได้รับการอนุมัติแล้ว.` };
    }
  }

  return { success: false, message: 'ไม่พบผู้ใช้นี้ในระบบ.' };
}

function changePassword(username, oldPassword, newPassword) {
  if (!username || !oldPassword || !newPassword) {
    return { success: false, message: 'กรุณากรอกข้อมูลให้ครบ.' };
  }

  const usersSheet = getUsersSheet();
  const data = usersSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0].toLowerCase() === username.toLowerCase()) {
      const status = data[i][3];
      if (status !== "Approved") {
        return { success: false, message: 'ผู้ใช้ยังไม่ได้รับการอนุมัติจาก Admin.' };
      }

      const oldPasswordHash = hashPassword(oldPassword);
      if (data[i][1] === oldPasswordHash) {
        const newPasswordHash = hashPassword(newPassword);
        usersSheet.getRange(i + 1, 2).setValue(newPasswordHash);
        return { success: true, message: 'เปลี่ยนรหัสผ่านสำเร็จ' };
      } else {
        return { success: false, message: 'รหัสผ่านเดิมไม่ถูกต้อง.' };
      }
    }
  }

  return { success: false, message: 'ไม่พบผู้ใช้ที่มีชื่อดังกล่าว.' };
}

function getWebAppUrl() {
  return ScriptApp.getService().getUrl();
}

/************************************************************
 * Price Alert Dashboard Functions
 ************************************************************/

function installSheet() {
  const sheetName = "TAProAlerts";
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (sheet) {
    Logger.log(`ชีท "${sheetName}" มีอยู่แล้วในสเปรดชีทนี้`);
    return;
  }

  sheet = spreadsheet.insertSheet(sheetName);
  const headers = [
    "ID","Type","Symbol","Target Price","Message","Condition",
    "Status","Run ID","Alert Type","Username","CreatedAt","Model","ActivatedAt"
  ];
  sheet.appendRow(headers);

  const runIdColumn = 8; // Col H
  sheet.getRange(2, runIdColumn, sheet.getMaxRows() - 1).setNumberFormat("@");
  Logger.log(`สร้างชีท "${sheetName}" เรียบร้อยแล้ว`);
}

function getSheet() {
  const sheetName = "TAProAlerts";
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.appendRow([
      "ID","Type","Symbol","Target Price","Message","Condition",
      "Status","Run ID","Alert Type","Username","CreatedAt","Model","ActivatedAt"
    ]);
    Logger.log(`สร้างชีท "${sheetName}" เรียบร้อยแล้ว พร้อมหัวตาราง`);
  } else {
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    let needUpdate = false;
    if (!headers.includes("CreatedAt")) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue("CreatedAt");
      needUpdate = true;
    }
    if (!headers.includes("Model")) {                                   // ← ตรวจ Model
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue("Model");
      needUpdate = true;
    }
    if (!headers.includes("ActivatedAt")) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue("ActivatedAt");
      needUpdate = true;
    }
    if (needUpdate) {
      Logger.log("อัปเดตคอลัมน์ CreatedAt / Model / ActivatedAt ในชีท TAProAlerts เรียบร้อยแล้ว.");
    }
    const runIdColumn = 8; 
    // Avoid rewriting the entire Run ID column on every 5-minute monitor/pull.
    // RUN-* values are strings; only repair legacy formatting when necessary.
    const runIdCell=sheet.getRange(2,runIdColumn);
    if(typeof runIdCell.getNumberFormat==='function' && runIdCell.getNumberFormat()!=="@")
      sheet.getRange(2,runIdColumn,Math.max(1,sheet.getLastRow()-1)).setNumberFormat("@");
  }
  return sheet;
}

function analyzeTrend15m(symbol) {
  const neutral={trend:'Neutral',strength:0,dataReady:false,dataReason:'HTF_DATA_NOT_READY',candleCounts:{},lockSide:'none',isStrong:false,isModerate:false,primaryTf:'D1/H4/H1'};
  const load=tf=>(typeof getAnalysisDataCached==='function'?getAnalysisDataCached(symbol,tf):null)||(typeof getForexDataCached==='function'?getForexDataCached(symbol,tf):null)||(typeof getForexData==='function'?getForexData(symbol,tf):null);
  const d1=load('1d'),h4=load('4h'),h1=load('1h');
  neutral.candleCounts={d1:d1?.candles?.length||0,h4:h4?.candles?.length||0,h1:h1?.candles?.length||0};
  if (neutral.candleCounts.h1<210||neutral.candleCounts.h4<210) {neutral.dataReason='HTF_CANDLES_INSUFFICIENT';return neutral;}
  const scoreTf=(data,weight)=>{
    const c=data.candles.slice(0,230), p=Number(c[0].c);
    const e25=calculateEMA(c,25),e50=calculateEMA(c,50),e100=calculateEMA(c,100),e200=calculateEMA(c,200);
    if (![e25,e50,e100,e200].every(a=>a.length>6)) return {bull:0,bear:0,state:taproStructureState_(c)};
    let bull=0,bear=0;
    if (p>e25[0]&&e25[0]>e50[0]&&e50[0]>e100[0]&&e100[0]>e200[0]) bull+=weight*0.55;
    if (p<e25[0]&&e25[0]<e50[0]&&e50[0]<e100[0]&&e100[0]<e200[0]) bear+=weight*0.55;
    const st=taproStructureState_(c,100,2);
    if (st.trend==='Bullish'||st.bos==='Bullish') bull+=weight*0.35;
    if (st.trend==='Bearish'||st.bos==='Bearish') bear+=weight*0.35;
    if (e25[0]>e25[5]&&e50[0]>=e50[5]) bull+=weight*0.10;
    if (e25[0]<e25[5]&&e50[0]<=e50[5]) bear+=weight*0.10;
    return {bull,bear,state:st,e25:e25[0],e50:e50[0],e100:e100[0],e200:e200[0]};
  };
  const a=scoreTf(h4,8),b=scoreTf(h1,8),d=d1?.candles?.length>=120?scoreTf(d1,2):{bull:0,bear:0,state:{trend:'Sideways'}};
  const bull=a.bull+b.bull+d.bull,bear=a.bear+b.bear+d.bear;
  let trend='Neutral',strength=0;
  if (bull>=9&&bull>bear+2) {trend='Bullish';strength=Math.min(18,Math.round(bull));}
  else if (bear>=9&&bear>bull+2) {trend='Bearish';strength=Math.min(18,Math.round(bear));}
  else strength=Math.min(8,Math.round(Math.max(bull,bear)));
  return {trend,strength,dataReady:true,dataReason:trend==='Neutral'?'HTF_MIXED_STRUCTURE':'HTF_STRUCTURE_ALIGNED',candleCounts:neutral.candleCounts,
    ema20:b.e25||null,ema50:b.e50||null,ema100:b.e100||null,ema200:b.e200||null,
    h1Ema50:b.e50||null,h1Ema100:b.e100||null,h1Ema200:b.e200||null,h4Ema50:a.e50||null,h4Ema100:a.e100||null,h4Ema200:a.e200||null,
    structure:{d1:d.state,h4:a.state,h1:b.state},primaryTf:'D1/H4/H1',lockSide:trend==='Bullish'?'buy':trend==='Bearish'?'sell':'none',isStrong:strength>=PRIMARY_TREND_STRONG,isModerate:strength>=PRIMARY_TREND_MODERATE};
}



function normalizeOrderType(value) {
  const s = String(value || "")
    .replace(/\s+/g, " ")
    .trim();

  if (!s) return null;

  // รองรับเฉพาะ Limit orders เท่านั้น (ตาม prompt rules)
  if (/buy\s*limit/i.test(s)) return "Buy Limit";
  if (/sell\s*limit/i.test(s)) return "Sell Limit";

  // Stop / Market มี semantics คนละแบบกับ Limit — reject พร้อม log
  // (เดิมเคยแปลงเป็น Limit เงียบ ๆ ซึ่งเสี่ยงได้ทิศ/ราคาไม่ตรงเจตนา)
  if (/(buy|sell)\s*(stop|market)/i.test(s)) {
    try {
      Logger.log(
        `normalizeOrderType REJECT: unsupported order mechanics "${s}" (Stop/Market not allowed)`,
      );
    } catch (e) {}
    return null;
  }

  // Direction-only labels: ยอมรับได้ เพราะบอกแค่ทิศ ไม่ได้บอก mechanics ที่ขัดกับ Limit
  if (/\blong\b/i.test(s)) return "Buy Limit";
  if (/\bshort\b/i.test(s)) return "Sell Limit";

  if (/^buy$/i.test(s)) return "Buy Limit";
  if (/^sell$/i.test(s)) return "Sell Limit";

  try {
    Logger.log(`normalizeOrderType REJECT: unrecognized order type "${s}"`);
  } catch (e) {}
  return null;
}

function validateCoreParsedFields(type, entry, sl, tp1) {
  const missing = [];
  if (!/^(Buy Limit|Sell Limit)$/i.test(String(type || '').trim())) missing.push('TypeOrder');
  if (!Number.isFinite(entry)) missing.push('Entry');
  if (!Number.isFinite(sl)) missing.push('StopLoss');
  if (!Number.isFinite(tp1)) missing.push('TP1');
  return missing;
}

function calculateEMA(input, period) {
  if (!Array.isArray(input) || input.length < period) return [];

  const latestFirst = [];
  for (let i = 0; i < input.length; i++) {
    const item = input[i];
    const value = (typeof item === 'number')
      ? item
      : (item && typeof item === 'object')
        ? Number(item.c)
        : NaN;

    if (!Number.isFinite(value)) return [];
    latestFirst.push(value);
  }

  // ระบบนี้ใช้ index 0 = ล่าสุด → กลับเป็นเก่าสุดก่อนคำนวณ
  const oldestFirst = latestFirst.slice().reverse();
  const k = 2 / (period + 1);

  const emaOldest = new Array(oldestFirst.length).fill(null);

  // เริ่มจาก SMA
  let sma = 0;
  for (let i = 0; i < period; i++) sma += oldestFirst[i];
  emaOldest[period - 1] = sma / period;

  // คำนวณ EMA ต่อไป
  for (let i = period; i < oldestFirst.length; i++) {
    emaOldest[i] = ((oldestFirst[i] - emaOldest[i - 1]) * k) + emaOldest[i - 1];
  }

  // กลับให้ index 0 = ล่าสุด เหมือนทั้งโปรเจกต์
  return emaOldest.reverse();
}

/* ANALYSIS PATCH 2026-09-08 v1
 * Contains only 6 replacement functions + 2 new helpers, NOT the full project.
 * Keep the existing hasValuePullback(), checkSimpleATR(), processAnalysisWithDetailedLog(),
 * alert monitoring, UTC handling, logging and notification functions unchanged.
 */

// NEW helper: one source of truth for the analysis constraints.
function taproAnalysisRules_(symbol) {
  const isXAU = String(symbol || '').toUpperCase().replace(/\//g, '').includes('XAU');
  return {
    version: 'STRUCTURE-BALANCED-RR22-20261117-v2',
    isXAU,
    minTp1Rr: isXAU ? 1.05 : 1.10,
    // null is an explicit JSON-safe absence of a fixed RR ceiling, not zero.
    maxTp1Rr: TAPRO_BALANCED_INPUTS.maxRR,
    tp1TargetPolicy: 'SUPPORTED_STRUCTURE_WITH_RR_CEILING',
    entrySpreadMult: isXAU ? 1.6 : 2.0,
    entryAtrMult: isXAU ? 0.08 : 0.15,
    slSpreadMult: isXAU ? 4.5 : 4.0,
    slAtrMult: isXAU ? TAPRO_BALANCED_INPUTS.minStopATR : 0.45,
    tpSpreadMult: isXAU ? 2.5 : 3.0,
    tpAtrMult: isXAU ? 0.30 : 0.35,
    maxSlAtrMult: isXAU ? 5.00 : 4.00,
    qcThreshold: isXAU ? 62 : (typeof QC_PASS_MIN === 'number' ? QC_PASS_MIN : 70),
    minSetupScore: isXAU ? 52 : 0,
    minEvidenceComponents: isXAU ? 3 : 0,
    minSetupStructure: isXAU ? 8 : 0,
    minSetupExecution: isXAU ? 5 : 0,
    minSetupLocationOrLiquidity: isXAU ? 5 : 0,
    // New structural validation applies to XAU only. These are proposed defaults,
    // not settings proven to maximize winrate by a market backtest.
    requireStructure: isXAU,
    stopStructureTf: '15m',
    stopBufferAtr: isXAU ? 0.10 : 0.15,
    stopBufferSpread: isXAU ? 1.5 : 2.0,
    targetBufferAtr: isXAU ? 0.10 : 0.15,
    targetBufferSpread: isXAU ? 2.0 : 3.0,
    pivotWindow: 2,
    pivotScan: 150,
    minStructureCandles: 40
  };
}

// RR remains a consequence of structural Entry/SL/TP1, not a target generator.
// Accept an explicit finite ceiling only for older snapshots / isolated tests.
function taproTp1RrAllowed_(rr, rules) {
  if (!Number.isFinite(rr) || !rules || !Number.isFinite(rules.minTp1Rr) ||
      rules.minTp1Rr <= 0 || rr + 1e-9 < rules.minTp1Rr) return false;
  return rules.maxTp1Rr == null || (Number.isFinite(rules.maxTp1Rr) &&
    rules.maxTp1Rr >= rules.minTp1Rr && rr <= rules.maxTp1Rr + 1e-9);
}

// REPLACE getAnalysisTfPack(): keep 5m first; add 15m for hasValuePullback().
function getAnalysisTfPack(tradeType, symbol) {
  const sym=String(symbol||'').toUpperCase().replace(/\//g,'');
  const type=String(tradeType||'').toLowerCase().trim();
  if (sym.includes('XAU')) return {s:['1d','4h','1h'],c:['1h','15m'],e:['15m','5m','1h'],p:['5m']};
  if (type==='scalping') return {s:['1h','15m'],c:['15m','5m'],e:['5m'],p:['1m']};
  if (type==='swingtrade') return {s:['1w','1d'],c:['4h','1h'],e:['15m'],p:['5m']};
  return {s:['4h','1h'],c:['15m'],e:['15m'],p:['5m']};
}



// NEW helper: confirmed pivots from the CLOSED, newest-first candles already supplied.
// No API calls, time conversion, price adjustment, sheet writes or order activation.
function taproStructureEvidence_(entryData, entryPrice, side, atr, spread, symbol) {
  const rules = taproAnalysisRules_(symbol);
  const e = Number(entryPrice);
  const a = Number(atr);
  const sp = Number(spread);
  const stopBuffer = Math.max(sp * rules.stopBufferSpread, a * rules.stopBufferAtr);
  const targetBuffer = Math.max(sp * rules.targetBufferSpread, a * rules.targetBufferAtr);
  const out = { ok: false, reasons: [], stopBuffer, targetBuffer,
    protection: null, opposing: null, roomToStructure: null, roomAfterBuffer: null,
    inspectedTfs: [], levels: [] };
  if (![e, a, sp].every(Number.isFinite) || e <= 0 || a <= 0 || sp < 0 ||
      !['buy', 'sell'].includes(side)) {
    out.reasons.push('structure-input-invalid');
    return out;
  }
  const sets = Array.isArray(entryData) ? entryData : [];
  const requestedTfs = rules.isXAU ? ['5m', rules.stopStructureTf, '1h'] :
    [String(sets[0]?.timeframe || '').toLowerCase()];
  const seen = new Set();
  requestedTfs.forEach(tf => {
    if (seen.has(tf)) return;
    seen.add(tf);
    const data = sets.find(d => String(d?.timeframe || '').toLowerCase() === tf);
    const candles = data?.candles;
    if (!Array.isArray(candles) || candles.length < rules.minStructureCandles) {
      out.reasons.push('structure-candles-insufficient:' + tf);
      return;
    }
    const c = candles.slice(0, rules.pivotScan + rules.pivotWindow + 1);
    if (c.some(k => !k || ![k.h, k.l, k.c].every(v =>
      v !== null && v !== '' && Number.isFinite(Number(v))) ||
      Number(k.h) < Number(k.l) || Number(k.c) > Number(k.h) || Number(k.c) < Number(k.l))) {
      out.reasons.push('structure-candles-invalid:' + tf);
      return;
    }
    out.inspectedTfs.push(tf);
    const w = rules.pivotWindow;
    for (let i = w; i < Math.min(rules.pivotScan, c.length - w); i++) {
      const window = c.slice(i - w, i + w + 1);
      const high = Number(c[i].h);
      const low = Number(c[i].l);
      const isHigh = window.every(k => Number(k.h) <= high) && window.some(k => Number(k.h) < high);
      const isLow = window.every(k => Number(k.l) >= low) && window.some(k => Number(k.l) > low);
      const newer = c.slice(0, i);
      // A close through a pivot invalidates it in this conservative structural model.
      if (isHigh && !newer.some(k => Number(k.c) > high)) {
        out.levels.push({ kind: 'high', price: high, tf, index: i });
      }
      if (isLow && !newer.some(k => Number(k.c) < low)) {
        out.levels.push({ kind: 'low', price: low, tf, index: i });
      }
    }
  });
  const rank = list => list.sort((x, y) => Math.abs(x.price - e) - Math.abs(y.price - e) || x.index - y.index);
  const stopTf = rules.isXAU ? rules.stopStructureTf : requestedTfs[0];
  out.protection = rank(out.levels.filter(l => l.tf === stopTf &&
    (side === 'buy' ? l.kind === 'low' && l.price < e : l.kind === 'high' && l.price > e)))[0] || null;
  // Hybrid fallback: allow a confirmed 3-candle reaction on 15m when the wider pivot is absent.
  // 5m is never used as the protective anchor.
  if (!out.protection && rules.isXAU) {
    const m15 = sets.find(d => String(d?.timeframe || '').toLowerCase() === '15m');
    const c15 = Array.isArray(m15?.candles) ? m15.candles.slice(0, 14) : [];
    const micro = [];
    for (let i = 1; i < Math.min(10, c15.length - 1); i++) {
      const k=c15[i], newer=c15.slice(0,i);
      if (side==='buy' && Number(k.l)<e && Number(k.l)<=Number(c15[i-1].l) && Number(k.l)<=Number(c15[i+1].l) && newer.some(x=>Number(x.c)>Number(k.h)))
        micro.push({kind:'low',price:Number(k.l),tf:'15m',index:i,source:'confirmed-micro-reaction'});
      if (side==='sell' && Number(k.h)>e && Number(k.h)>=Number(c15[i-1].h) && Number(k.h)>=Number(c15[i+1].h) && newer.some(x=>Number(x.c)<Number(k.l)))
        micro.push({kind:'high',price:Number(k.h),tf:'15m',index:i,source:'confirmed-micro-reaction'});
    }
    out.protection = rank(micro)[0] || null;
    if (out.protection) out.levels.push(out.protection);
  }
  out.opposing = rank(out.levels.filter(l =>
    side === 'buy' ? l.kind === 'high' && l.price > e : l.kind === 'low' && l.price < e))[0] || null;
  if (rules.isXAU && typeof taproRefineStructuralEvidence_==='function')
    taproRefineStructuralEvidence_(out,sets,e,side,a,sp,symbol);
  if (out.opposing) {
    out.roomToStructure = Math.abs(out.opposing.price - e);
    out.roomAfterBuffer = out.roomToStructure - targetBuffer;
  }
  out.ok = out.reasons.length === 0;
  return out;
}

// REPLACE softGateCoreSetup(): structural checks reject; never move Entry/SL/TP1.
function softGateCoreSetup(alerts, symbol, entryData, atr, tradeType, marketSnapshot = null) {
  const rules = taproAnalysisRules_(symbol);
  const reasons = [];
  const list = Array.isArray(alerts) ? alerts : [];
  const entry = list.find(a => a?.alertType === 'Entry');
  const sl = list.find(a => a?.alertType === 'SL');
  const tp1 = list.find(a => a?.alertType === 'TP1');
  const metrics = { minTp1RrToSave: rules.minTp1Rr, maxTp1RrToSave: rules.maxTp1Rr };
  const result = () => ({ ok: reasons.length === 0, reasons, metrics });
  if (!entry || !sl || !tp1) {
    reasons.push('ข้อมูลหลักไม่ครบ (ต้องมี Entry, SL, TP1)');
    return result();
  }
  const validPrice = v => (typeof v === 'number' || typeof v === 'string') &&
    String(v).trim() !== '' && Number.isFinite(Number(v)) && Number(v) > 0;
  if (![entry.price, sl.price, tp1.price].every(validPrice)) {
    reasons.push('ราคา Entry / SL / TP1 ไม่ถูกต้อง');
    return result();
  }
  const type = String(entry.type || '').toLowerCase().trim();
  const isBuy = type === 'buy limit';
  const isSell = type === 'sell limit';
  const e = Number(entry.price), s = Number(sl.price), t1 = Number(tp1.price);
  if (!isBuy && !isSell) reasons.push('ต้องเป็น Buy Limit หรือ Sell Limit เท่านั้น');
  if (isBuy && !(s < e && t1 > e)) reasons.push('Buy ต้องมี SL < Entry < TP1');
  if (isSell && !(t1 < e && s > e)) reasons.push('Sell ต้องมี TP1 < Entry < SL');
  const spread = marketSnapshot ? Number(marketSnapshot.spread) : Number(getSymbolSpread(symbol) || 0);
  const spot = marketSnapshot ? Number(marketSnapshot.spot) :
    (typeof taproMt5Enabled_==='function' && taproMt5Enabled_(symbol)
      ? Number(getCurrentPrice(symbol) ?? NaN)
      : Number(getCurrentPrice(symbol) ?? entryData?.[0]?.candles?.[0]?.c ?? NaN));
  const safeATR = Number(atr);
  if (!Number.isFinite(safeATR) || safeATR <= 0 || !Number.isFinite(spread) || spread < 0) {
    reasons.push('ATR / Spread ไม่ถูกต้อง');
    return result();
  }
  const risk = Math.abs(e - s), reward1 = Math.abs(t1 - e);
  const rr1 = risk > 0 ? reward1 / risk : 0;
  const entryMinDist = Math.max(spread * rules.entrySpreadMult, safeATR * rules.entryAtrMult);
  const slMinDist = Math.max(spread * rules.slSpreadMult, safeATR * rules.slAtrMult);
  const tp1MinDist = Math.max(spread * rules.tpSpreadMult, safeATR * rules.tpAtrMult);
  Object.assign(metrics, { spot, risk, reward1, rr1, entryMinDist, slMinDist, tp1MinDist,
    atr: safeATR, spread, nearestOpposing: null });
  if (!Number.isFinite(spot) || spot <= 0) reasons.push('ไม่พบ spot สำหรับตรวจ Limit');
  else if (isBuy && e >= spot) reasons.push('Buy Limit ต้องต่ำกว่า spot');
  else if (isSell && e <= spot) reasons.push('Sell Limit ต้องสูงกว่า spot');
  else if (Math.abs(spot - e) + 1e-9 < entryMinDist) reasons.push('Entry ใกล้ราคาปัจจุบันเกินไป');
  if (risk <= 0 || risk + 1e-9 < slMinDist) reasons.push('SL ใกล้เกินเกณฑ์ ATR / Spread');
  if (risk / safeATR > rules.maxSlAtrMult + 1e-9) reasons.push('SL กว้างเกินเกณฑ์ ATR');
  if (reward1 + 1e-9 < tp1MinDist) reasons.push('TP1 ใกล้เกินเกณฑ์ ATR / Spread');
  if (!taproTp1RrAllowed_(rr1, rules)) {
    const required = rules.maxTp1Rr == null ? `อย่างน้อย ${rules.minTp1Rr.toFixed(2)} (ไม่มีเพดานตายตัว; TP ต้องอิงโครงสร้าง)` :
      `อยู่ ${rules.minTp1Rr.toFixed(2)}–${rules.maxTp1Rr.toFixed(2)}`;
    reasons.push(`RR TP1 ต้อง${required} (ได้ ${rr1.toFixed(4)})`);
  }
  if (rules.requireStructure && (isBuy || isSell)) {
    const evidence = taproStructureEvidence_(entryData, e, isBuy ? 'buy' : 'sell', safeATR, spread, symbol);
    metrics.structure = evidence;
    metrics.nearestOpposing = evidence.opposing?.price ?? null;
    reasons.push(...evidence.reasons);
    if (!evidence.protection || !Number.isFinite(evidence.protection.price) ||
        !Number.isFinite(evidence.stopBuffer)) reasons.push('NO_PROTECTIVE_ANCHOR_AT_ENTRY');
    if (!evidence.opposing || !Number.isFinite(evidence.opposing.price) ||
        !Number.isFinite(evidence.roomAfterBuffer) || !Number.isFinite(evidence.targetBuffer)) reasons.push('NO_OPPOSING_TARGET');
    if (evidence.protection) {
      const boundary = evidence.protection.price + (isBuy ? -evidence.stopBuffer : evidence.stopBuffer);
      if (isBuy ? s > boundary + 1e-9 : s < boundary - 1e-9) {
        reasons.push(`SL ต้องพ้น swing ${evidence.protection.tf} ที่ ${evidence.protection.price} พร้อม buffer ${evidence.stopBuffer.toFixed(6)}`);
      }
    }
    if (evidence.opposing) {
      // Reject insufficient room too; do not skip the close opposing level.
      if (evidence.roomAfterBuffer + 1e-9 < tp1MinDist ||
          evidence.roomAfterBuffer + 1e-9 < risk * rules.minTp1Rr) {
        reasons.push('TP1 room-insufficient: พื้นที่ก่อนชนแนวตรงข้ามไม่พอ');
      }
      if (reward1 > evidence.roomAfterBuffer + 1e-9) {
        reasons.push(`TP1 ต้องอยู่ก่อนแนว ${evidence.opposing.tf} ที่ ${evidence.opposing.price} พร้อม buffer ${evidence.targetBuffer.toFixed(6)}`);
      }
    }
  } else if (!rules.isXAU && (isBuy || isSell)) {
    // Preserve the existing non-XAU structural check; no new FX strategy policy.
    const candles = entryData?.[0]?.candles || [];
    if (candles.length >= 40) {
      const opp = _pickLocalSwing(candles, e, isBuy ? 'sell' : 'buy', 3, 150);
      if (opp && Number.isFinite(opp.price)) {
        metrics.nearestOpposing = opp.price;
        const buffer = Math.max(spread * 3, safeATR * 0.15);
        if (Math.abs(opp.price - e) > tp1MinDist &&
            (isBuy ? t1 > opp.price - buffer : t1 < opp.price + buffer)) {
          reasons.push('TP1 อยู่เลย/ชิดแนวตรงข้ามเกินไป');
        }
      }
    }
  }
  return result();
}

// REPLACE debugQualityCheck(): same score weights/thresholds, stronger hard validation.
function debugQualityCheck(alerts, symbol, structuralData, confirmationData, entryData, atr, tradeType, indicators, thresholdRequested, setupModeRequested = null, marketSnapshot = null) {
  const rules=taproAnalysisRules_(symbol), reasons=[], contextNotes=[];
  const hasThreshold=thresholdRequested!==null&&thresholdRequested!==undefined&&String(thresholdRequested).trim()!==''&&Number.isFinite(Number(thresholdRequested));
  const threshold=hasThreshold?Math.max(0,Math.min(100,Number(thresholdRequested))):rules.qcThreshold;
  const gate=softGateCoreSetup(alerts,symbol,entryData,atr,tradeType,marketSnapshot);
  reasons.push(...gate.reasons);
  const list=Array.isArray(alerts)?alerts:[], entry=list.find(a=>a?.alertType==='Entry'), sl=list.find(a=>a?.alertType==='SL'), tp1=list.find(a=>a?.alertType==='TP1');
  const metrics=Object.assign({},gate.metrics,{minTp1Rr:rules.minTp1Rr,maxTp1Rr:rules.maxTp1Rr});
  const spread=Number(metrics.spread ?? getSymbolSpread(symbol) ?? 0);
  const ctx=marketSnapshot?.context || taproInstitutionalContext_(symbol,structuralData,confirmationData,entryData,atr,spread,metrics.spot);
  metrics.institutionalContext=ctx;
  const breakdown={context:0,location:0,liquidity:0,structure:0,execution:0,riskTarget:0,penalties:[]};
  if (!entry||!sl||!tp1) reasons.push('ข้อมูลหลักไม่ครบ (Entry/SL/TP1)');
  let primaryTrend={trend:'Neutral',strength:0}; try{primaryTrend=marketSnapshot?.trend || getPrimaryTrendBias(symbol)||primaryTrend;}catch(e){}
  const side=normalizeEntrySideFromType(entry?.type);
  const admission=rules.isXAU ? taproResolveSetup_(ctx,side,symbol,setupModeRequested,primaryTrend,{entry:entry?.price}) : null;
  const ss=rules.isXAU ? admission?.setup : side==='buy'?ctx.buy:side==='sell'?ctx.sell:null;
  if (ss) {
    breakdown.context=Math.min(20,ss.context||0);
    breakdown.location=Math.min(20,ss.location||0);
    breakdown.liquidity=Math.min(20,ss.liquidity||0);
    breakdown.structure=Math.min(20,ss.structure||0);
    breakdown.execution=Math.min(10,ss.execution||0);
  }
  if (rules.isXAU) {
    if (!ctx.dataReady) reasons.push('Hybrid context data ไม่พร้อม');
    metrics.setupAdmission=admission;
    if (!admission.ok) reasons.push(admission.reason);
    reasons.push(...taproPlannedRiskReasons_(admission,list,symbol,atr,spread,ctx,entryData));
  }
  const rr=Number(metrics.rr1);
  const riskOk=taproTp1RrAllowed_(rr,rules);
  if (riskOk) breakdown.riskTarget+=6;
  if (Number(metrics.risk)>0&&Number(metrics.reward1)>0) breakdown.riskTarget+=2;
  if (metrics.structure?.opposing&&Number(metrics.structure.roomAfterBuffer)>=Number(metrics.reward1)) breakdown.riskTarget+=2;
  if (entry&&Number.isFinite(Number(metrics.spot))) {
    const dist=Math.abs(Number(metrics.spot)-Number(entry.price));
    if (dist<Number(metrics.entryMinDist||0)) reasons.push('Entry ใกล้ spot เกินเกณฑ์');
  }
  const direction=taproDirectionDecision_(entry?.type,primaryTrend,ctx,symbol,admission?.mode || setupModeRequested);
  if(rules.isXAU) {
    reasons.push(...direction.reasons);
    breakdown.penalties.push(...direction.penalties.map(p=>p.code));
    const conflict=direction.penalties.find(p=>p.code==='opposing-structure-break');
    if(conflict) {
      breakdown.opposingBreak={frames:conflict.frames,points:conflict.points};
      contextNotes.push(conflict.frames.join('/').toUpperCase()+' ปิดทะลุโครงสร้างสวนแผน หัก QC รวม -'+conflict.points+' คะแนน');
    }
  } else if (primaryTrend.isStrong&&isCounterTrendType(entry?.type,primaryTrend)) {
    reasons.push(`Trend Lock ไม่ผ่าน: ${entry?.type} สวน ${primaryTrend.trend}`);breakdown.penalties.push('counter-trend');
  }
  const raw=breakdown.context+breakdown.location+breakdown.liquidity+breakdown.structure+breakdown.execution+breakdown.riskTarget;
  const score=Math.max(0,Math.min(100,raw-(rules.isXAU?direction.penaltyPoints:breakdown.penalties.length*5)));
  if(score<threshold) reasons.push(`QC_SCORE_BELOW_THRESHOLD: ${score} < ${threshold}`);
  const unique=Array.from(new Set(reasons));
  contextNotes.push(`Hybrid ${ctx.version} | preferred=${ctx.preferredSide} | mode=${admission?.mode || setupModeRequested || ss?.bestMode || 'N/A'} | location=${ctx.dealingRange.location}`);
  contextNotes.push('QC score คือคุณภาพเงื่อนไข ไม่ใช่ win probability');
  if (admission?.phase==='PENDING_LIMIT') contextNotes.push('Pending Limit: ตั้งรอกลับเข้าโซน ไม่ได้ยืนยันว่าโซนจะรับอยู่; Limit เข้าเมื่อแตะราคา ไม่รอแท่งกลับตัว');
  return {ok:unique.length===0&&score>=threshold,score,maxScore:100,percentage:score,threshold,reasons:unique,hardReasons:unique,contextNotes,breakdown,metrics,
    version:taproIsXauUsd_(symbol)?'ORDERED-EVIDENCE-20261212-v2':'ORDERED-EVIDENCE-2026-09-22-v1'};
}



// REPLACE prompt builder: same output field names; RR and structural policy match QC.
function generateAdvancedMultiTimeframePrompt(symbol, structuralData, confirmationData, entryData, tradeType, atr, _unused, failReasons = [], trace = null, historyUser = null) {
  const rules=taproAnalysisRules_(symbol);
  const num=v=>v!==null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const currentPrice=num(getCurrentPrice(symbol));
  const spread=Number(getSymbolSpread(symbol)||0), safeAtr=num(atr);
  const formatted=String(formatDecimal(symbol,currentPrice||0));
  const priceDecimals=formatted.includes('.')?formatted.split('.')[1].length:0;
  let trend={trend:'Neutral',strength:0}; try{trend=getPrimaryTrendBias(symbol)||trend;}catch(e){}
  const summarize=data=>{
    const c=data?.candles||[]; if(c.length<20)return null;
    const st=taproStructureState_(c,100,2), e25=calculateEMA(c,25)[0],e50=calculateEMA(c,50)[0],e100=calculateEMA(c,100)[0],e200=calculateEMA(c,200)[0];
    let rsi=null,stoch=null; try{rsi=calculateRSI(c,14,120,atr);}catch(e){} try{stoch=calculateStochastic(c,tradeType);}catch(e){}
    return {tf:data.timeframe,structure:{trend:st.trend,bos:st.bos,choch:st.choch,lastHigh:st.lastHigh,lastLow:st.lastLow},ema:{e25:num(e25),e50:num(e50),e100:num(e100),e200:num(e200)},rsi:num(rsi?.currentRSI),stoch:stoch?.signal||'Neutral',recent:c.slice(0,10).map(k=>({o:num(k.o),h:num(k.h),l:num(k.l),c:num(k.c),t:k.t}))};
  };
  const ctx=taproInstitutionalContext_(symbol,structuralData,confirmationData,entryData,safeAtr,spread,currentPrice);
  const targetContext=historyUser===Username&&rules.isXAU&&tradeType==='daytrade'?
    {username:historyUser,asOf:Date.now(),rows:taproTargetHistory_()}:null;
  const candidateBook=buildEntryCandidateBook_(symbol,entryData,safeAtr,currentPrice,spread,trend,ctx,targetContext);
  // Observer-only snapshot: not included in EventsJSON or the provider prompt.
  // A paper plan uses only facts available at this point, before the AI responds.
  if (trace) trace.paperSnapshot={symbol,tradeType,atr:safeAtr,spot:currentPrice,spread,trend,context:ctx,
    structuralData,confirmationData,entryData,book:candidateBook,capturedTs:Date.now()/1000};
  taproTrace_(trace,'CANDIDATES',{count:candidateBook.candidates.length,admissibleCount:candidateBook.admissibleCount,admissionBlocks:candidateBook.admissionBlocks,sides:candidateBook.sides,
    buyMode:ctx.buy.bestMode,sellMode:ctx.sell.bestMode,buyEligible:ctx.buy.eligible,sellEligible:ctx.sell.eligible});
  if(rules.isXAU) logEntryCandidateBook_(symbol,candidateBook);
  // Zone/structure decisions already consumed full pivots. Avoid resending hundreds
  // of pivot records alongside the same structure summaries and planning zones.
  const compactStructure=s=>Object.fromEntries(Object.entries(s||{}).map(([tf,state])=>{
    const {pivots,...summary}=state||{};return [tf,summary];
  }));
  const promptContext={...ctx,structure:compactStructure(ctx.structure)};
  const promptTrend={...trend,structure:compactStructure(trend.structure)};
  const compactAdmission=admission=>{
    const {setup,alternatives,executionNotice,scoreBasis,...summary}=admission;return summary;
  };
  const promptBook={...candidateBook,candidates:candidateBook.candidates.map(c=>({...taproPromptCandidate_(c),
    setupAdmissions:Object.fromEntries(Object.entries(c.setupAdmissions||{}).map(([mode,a])=>[mode,
      a.ok?{ok:true,phase:a.phase,variant:a.variant,qcScore:a.qcScore,zone:a.zone,awaiting:a.awaiting}:
        {ok:false,reason:a.direction?.reasons?.[0]||a.riskReasons?.[0]||a.pendingReason||a.reason,qcScore:a.qcScore}]))
  }))};
  const data={symbol,tradeType,currentPrice,priceDecimals,atr:safeAtr,spread,analysisVersion:taproPolicy_().version,primaryTrend:promptTrend,institutionalContext:promptContext,
    planQualityPolicy:typeof taproPlanQualityPolicy_==='function'&&taproPlanQualityPolicy_().enabled?
      {version:TAPRO_PRICE_QUALITY_VERSION,rankingOnly:true,notice:taproStructuralQualityInstruction_()}:null,
    directionPolicy:rules.isXAU?'HTF is a bias, not a blanket side lock. Counter-trend against moderate/strong HTF requires an admissible REVERSAL with sweep and shift. Preferred side is a score preference. Incomplete setups remain invalid. Geometry candidates alone do not authorize an entry.':'Existing FX trend rules apply.',
    setupAdmissionPolicy:rules.isXAU?{minScore:rules.minSetupScore,minEvidenceComponents:rules.minEvidenceComponents,minStructure:rules.minSetupStructure,minExecution:rules.minSetupExecution,minLocationOrLiquidity:rules.minSetupLocationOrLiquidity,eligibleMayBeSoft:true,modeRequirements:taproSetupRequirements_(),m5Role:'Bonus confirmation; not required for a supported pending Limit',
      pendingLimit:{enabled:true,modes:['PULLBACK_CONTINUATION','BREAKOUT_RETEST','RANGE_REVERSION'],maxEntryDistanceATR:3.5,
        requiredNow:'Continuation: H1 directional bias, M15 aligned OR unbroken Sideways consolidation, no opposing H4. Breakout: accepted break and aligned H1/M15. Range: established Sideways M15, at least 2 separated tests of each edge, Entry only at a tested edge. All modes require supplied zones, correct limit side, structural SL and real target room.',
        notRequiredYet:'Return to zone, retest hold, M5 turn. These are future hypotheses, never observed facts.',
        scoreBasis:'Continuation: context <=20, location 20, liquidity 0, structure 12 (aligned) or 8 (unbroken consolidation), execution 10. Range: context 12, location 20, repeated edge evidence 8, bounded structure 12, execution 10. Same riskTarget <=10 and QC threshold.',
        authority:'Use candidate.setupAdmissions for candidate-specific pending permissions. Side-level setupAdmissions describe observed setups only. Missing retest alone is not a veto on a supported pending plan.',
        execution:'A broker Limit fills on touch; no post-touch candle confirmation is promised.'}}:null,
    setupAdmissions:rules.isXAU?Object.fromEntries(['buy','sell'].map(side=>[side,{
      selected:compactAdmission(taproResolveSetup_(ctx,side,symbol,null,trend)),
      modes:Object.fromEntries(Object.keys(taproSetupRequirements_()).map(mode=>[mode,{
        admission:compactAdmission(taproSetupAdmission_(ctx,side,symbol,mode)),
        direction:taproDirectionDecision_(side==='buy'?'Buy Limit':'Sell Limit',trend,ctx,symbol,mode)
      }]))
    }])):null,
    rules:{limitOnly:true,minTp1Rr:rules.minTp1Rr,maxTp1Rr:rules.maxTp1Rr,tp1TargetPolicy:rules.tp1TargetPolicy,qcThreshold:rules.qcThreshold,minSetupScore:rules.minSetupScore,minEntryDistance:Math.max(spread*rules.entrySpreadMult,safeAtr*rules.entryAtrMult),minSLDistance:Math.max(spread*rules.slSpreadMult,safeAtr*rules.slAtrMult),maxSLDistance:safeAtr*rules.maxSlAtrMult,minTP1Distance:Math.max(spread*rules.tpSpreadMult,safeAtr*rules.tpAtrMult),stopStructureTf:rules.stopStructureTf},
    tfSummary:{structural:(structuralData||[]).map(summarize).filter(Boolean),confirmation:(confirmationData||[]).map(summarize).filter(Boolean),entry:(entryData||[]).map(summarize).filter(Boolean)},entryCandidateBook:promptBook,failReasons:(failReasons||[]).slice(-10)};
  return `You are the execution judge for an XAU/FX trading system. Use ONLY JSON_DATA; never invent price levels, news, order flow or liquidity.\nJSON_DATA:\n${JSON.stringify(data)}\n\nDECISION HIERARCHY\n1. CONTEXT: D1/H4/H1 market structure and primary trend. EMA 25/50/100/200 is confluence, not the main reason.\n2. LOCATION: Premium/Discount/Equilibrium is context, not an automatic veto. Evaluate location at the proposed Entry, not only the current spot. An accepted breakout may set a Limit for a FUTURE retest.\n3. SETUP MODE: evaluate REVERSAL, PULLBACK_CONTINUATION, BREAKOUT_RETEST and RANGE_REVERSION independently. REVERSAL requires an observed sweep and shift. Continuation/breakout may use OBSERVED_SETUP or a candidate-specific PENDING_LIMIT admission. Do not require the planned return to have already happened.\n4. CONFIRMATION: 15m is minimum structure. 5m alignment adds quality but is not mandatory when the observed or pending setup admission and QC are met. BOS/CHoCH/displacement/FVG are combined according to the selected setup mode; FVG alone is never enough.\n5. EXECUTION: limit orders only. Buy Limit below current price; Sell Limit above current price. 5m is supporting confirmation; 15m is the minimum entry structure.\n6. RISK: SL must be beyond structural invalidation plus buffer. Never tighten SL merely to manufacture RR.\n7. TARGET: choose opposing/internal liquidity first, then check RR. Require RR >= ${rules.minTp1Rr.toFixed(2)}. maxTp1Rr=null means no fixed upper RR ceiling, not zero; respect a finite maximum only when explicitly supplied. TP1 must be before the NEAREST supported opposing level minus its buffer. Never skip a nearer obstacle to chase a higher RR. Respect the configured finite RR ceiling; choose an independently supported nearer target or valid structural stop alternative, otherwise reject. Never manufacture a target or widen a stop merely to meet the ceiling. A higher RR is not proof of quality or a win probability. If the nearest target cannot meet minimum RR, return Invalid Condition. Do not create TP from a fixed R multiple before identifying market target.\n\nXAU RULES\n- REVERSAL BUY: prefer sell-side sweep in Discount/Equilibrium plus bullish shift. REVERSAL SELL: prefer buy-side sweep in Premium/Equilibrium plus bearish shift.\n- PULLBACK_CONTINUATION: For PENDING_LIMIT, require H1 directional bias with M15 aligned OR Sideways consolidation that retains a supplied unbroken M15 swing/FVG zone, and no opposing H4. M15 Sideways alone does not veto variant H1_TREND_M15_CONSOLIDATION. Place the Limit BEFORE the future pullback; no pullback-hold, sweep or M5 turn is required. A held pullback can also qualify under the observed setup policy.\n- BREAKOUT_RETEST: require an ALREADY accepted 15m break and H1/M15 alignment. A PENDING_LIMIT may wait at the broken level BEFORE retest/hold; do not invent a breakout that has not occurred. M5 confirmation is optional. Premium alone does NOT invalidate a bullish breakout; Discount alone does NOT invalidate a bearish breakdown.\n- RANGE_REVERSION: use only an established Sideways M15 range with at least 2 separated closed-bar swing tests of EACH boundary. Place Entry at a supplied edge zone, never mid-range. SL must invalidate that tested edge with buffer. No sweep, breakout or synchronized directional trend is required; directionPolicy and real target room still apply.\n- For XAU daytrade, H4/H1 drive directional context; D1 is context only and may reduce quality but should not automatically block a valid intraday setup.\n- A zone alone is not sufficient: validate the mode-specific context and M15 structural evidence, then validate the proposed limit distance, SL, target room and QC. Limit orders fill on touch, not after a future confirmation candle.\n- Mixed context is not automatically Invalid. Use side-level setupAdmissions for OBSERVED_SETUP and each entryCandidateBook.candidate.setupAdmissions for PENDING_LIMIT. A candidate mode with ok=true can qualify even when every side-level observed admission is false, eligible=false or hybridState=WAIT. bestMode is not a veto. Do not output Invalid solely because the future retest/pullback/M5 turn has not happened. Evaluate admitted candidates first. Do not add extra synchronization, sweep, displacement or M5-turn vetoes to an admitted consolidation/range candidate. If declining all admitted candidates, state concrete conflicting supplied price/structure evidence. Output Invalid when no supported plan passes or geometry fails.\n- Indicators (RSI/Stoch/EMA) may confirm but must not override structure/liquidity.\n- Prefer a supplied entryCandidateBook plan with setupAdmissions[SetupMode].ok=true. Copy its Entry/SL/TP1 unchanged. A different pending Entry must be inside institutionalContext.planning.zones for that side/mode and satisfy identical constraints. Never force an order or invent an unlisted pending zone.\n- Evaluate BUY and SELL independently. Do not infer the opposite side merely because one side fails.\n- Only Entry, StopLoss and TP1 are price outputs. Review all three as essential: Entry location and failure scenario; StopLoss M15 and any supplied confirmed H1 invalidation anchor, liquidity/wick clearance, structural buffer and ATR/spread fit; TP1 nearest opposing structure, intervening obstacle, buffer and distance versus observed volatility/horizon. Summarize evidence in EntryAssessment, StopLossAssessment and TakeProfitAssessment (at most two concise Thai sentences each). Do not add future-confirmation requirements, new hard thresholds, probabilities or extra targets. A high RR alone is not evidence the target is reachable.\n- Explain in no more than 4 concise lines, explicitly distinguishing observed evidence from the future return/hold hypothesis. State PENDING_LIMIT when using that phase and do not describe the future retest as confirmed.\n\n<OUTPUT>\nTypeOrder: Buy Limit | Sell Limit | Invalid Condition\nSetupMode: REVERSAL | PULLBACK_CONTINUATION | BREAKOUT_RETEST | RANGE_REVERSION | NONE\nEntry: ...\nStopLoss: ...\nTP1: ...\nEntryAssessment: ...\nStopLossAssessment: ...\nTakeProfitAssessment: ...\nAnalysis: ...\nBuyAssessment: ...\nSellAssessment: ...\nScoreTotal: ...\nScoreBreakdown: { Context:..., Location:..., LiquidityEvent:..., StructureShift:..., Execution:..., RiskTarget:... }\nConfidencePct: ...\nHorizon: ...\n</OUTPUT>`;
}



// REPLACE re-prompt builder: reuse EXACTLY the same constraints as the first attempt.
function buildTrendAlignedReprompt(symbol, structuralData, confirmationData, entryData,
  tradeType, atr, targetTrend) {
  const side = targetTrend === 'Bullish' ? 'Buy Limit' : targetTrend === 'Bearish' ? 'Sell Limit' : null;
  if (!side) throw new Error('targetTrend ต้องเป็น Bullish หรือ Bearish');
  return generateAdvancedMultiTimeframePrompt(symbol, structuralData, confirmationData,
    entryData, tradeType, atr, null, [
      `Mandatory direction: ${side}, aligned with ${targetTrend}. Re-derive levels from structure.`,
      'If no compliant setup exists in this direction, return Invalid Condition; do not force a trade.'
    ]) + `\nDIRECTION OVERRIDE: Only ${side} or Invalid Condition is allowed. All primary RR/structure rules still apply.`;
}

// Three brief evidence findings, not private reasoning or new admission thresholds.
function diagnoseSingleTpConfiguration() {
  taproPaperRequireOperator_();
  const keys=Object.keys(taproGemini38Schema_().json_schema.schema.properties),rules=taproAnalysisRules_('XAU/USD');
  const result={version:'SINGLE-TP-LEVEL-REVIEW-20261021-v1',primaryAlerts:['Entry','SL','TP1'],
    schemaHasThreeAssessments:['EntryAssessment','StopLossAssessment','TakeProfitAssessment'].every(k=>keys.includes(k)),
    schemaHasExtraTargets:['TP2','TP3','TPMost'].some(k=>keys.includes(k)),maxTp1Rr:rules.maxTp1Rr,
    qcThreshold:rules.qcThreshold,minTp1Rr:rules.minTp1Rr,newsBeforeMinutes:NEWS_BEFORE_MINUTES,newsAfterMinutes:NEWS_AFTER_MINUTES,
    eaBridgeVersion:TAPRO_EA_BRIDGE_VERSION,paidAiCalls:0,brokerOrders:0,sheetWrites:0};
  result.passed=result.schemaHasThreeAssessments&&!result.schemaHasExtraTargets&&result.maxTp1Rr===TAPRO_BALANCED_INPUTS.maxRR;
  Logger.log('SINGLE_TP_DIAGNOSTIC '+JSON.stringify(result));return result;
}

function taproReadLevelAssessments_(content) {
  let obj=content;
  if(typeof obj==='string'){try{obj=JSON.parse(obj);}catch(error){obj=null;}}
  const clean=value=>typeof value==='string'?value.replace(/[\r\n\t\u0000-\u001f]+/g,' ').trim().slice(0,480):'';
  const text=typeof content==='string'?content:'';
  const read=(key)=>clean(obj?.[key]||((new RegExp('^'+key+'\\s*:\\s*(.+)$','mi').exec(text)||[])[1]));
  return {entry:read('EntryAssessment'),sl:read('StopLossAssessment'),tp:read('TakeProfitAssessment')};
}

function taproBuildLevelReview_(alerts, metrics, assessments, entryData, selectedCandidate = null) {
  const find=tag=>Number(alerts.find(a=>a.alertType===tag)?.price);
  const entry=find('Entry'),sl=find('SL'),tp=find('TP1'),risk=Math.abs(entry-sl),reward=Math.abs(tp-entry);
  if(![entry,sl,tp,risk,reward].every(n=>Number.isFinite(n)&&n>0))throw Error('LEVEL_REVIEW_INVALID_PRIMARY_PRICES');
  const selected=selectedCandidate&&typeof taproPaperMatches_==='function'&&taproPaperMatches_(selectedCandidate,alerts)?selectedCandidate:null;
  const evidence={...(metrics?.structure||{}),...(selected?{protection:selected.protection,stopBuffer:selected.stopBuffer}: {})},a=Number(metrics?.atr),buy=sl<entry;
  const finite=n=>Number.isFinite(n)?Number(n.toFixed(6)):null;
  const anchor=x=>x&&Number.isFinite(Number(x.price))?{price:Number(x.price),tf:String(x.tf||''),kind:String(x.kind||''),source:String(x.source||'confirmed-pivot'),index:Number.isFinite(x.index)?x.index:null}:null;
  const protection=anchor(evidence.protection),opposing=anchor(evidence.opposing);
  const c15=(entryData||[]).find(d=>String(d.timeframe).toLowerCase()==='15m')?.candles?.slice(0,20)||[];
  const valid=c15.filter(c=>Number.isFinite(Number(c.h))&&Number.isFinite(Number(c.l)));
  const observedRange=valid.length?Math.max(...valid.map(c=>Number(c.h)))-Math.min(...valid.map(c=>Number(c.l))):null;
  const brief=value=>typeof value==='string'?value.replace(/[\r\n\t\u0000-\u001f]+/g,' ').trim().slice(0,480):'';
  const model={entry:brief(assessments?.entry),sl:brief(assessments?.sl),tp:brief(assessments?.tp)};
  const boundary=protection&&Number.isFinite(evidence.stopBuffer)?protection.price+(buy?-evidence.stopBuffer:evidence.stopBuffer):null;
  return {version:'SINGLE-TP-LEVEL-REVIEW-20261021-v1',singleTarget:true,
    planQuality:selected?.planQuality||null,targetChoice:selected?.target||null,
    structuralQualityVersion:typeof TAPRO_PRICE_QUALITY_VERSION==='string'?TAPRO_PRICE_QUALITY_VERSION:null,
    stopNoise:evidence.stopNoise||null,
    entry:{price:entry,assessment:model.entry||'สรุปจากโค้ด: Limit อยู่ฝั่งรอราคาตามแผน; การแตะราคาไม่ยืนยันว่าโซนจะรับอยู่',origin:model.entry?'MODEL_SUMMARY':'RULE_FACTS',distanceFromSpot:finite(Math.abs(Number(metrics?.spot)-entry))},
    sl:{price:sl,assessment:model.sl||('สรุปจากโค้ด: '+(protection?'อ้างอิงจุดยกเลิกโครงสร้าง '+protection.tf+' ที่ '+protection.price:'ไม่มีคำอธิบายจากโมเดล')+'; ระยะเสี่ยง '+finite(risk)+' และตรวจ Buffer / ATR / Spread ตามเกณฑ์เดิม'),origin:model.sl?'MODEL_SUMMARY':'RULE_FACTS',anchor:protection,requiredBuffer:finite(evidence.stopBuffer),requiredBoundary:finite(boundary),extraClearance:finite(boundary===null?NaN:buy?boundary-sl:sl-boundary),riskDistance:finite(risk),riskATR:finite(a>0?risk/a:NaN),minDistance:finite(metrics?.slMinDist)},
    tp:{price:tp,assessment:model.tp||('สรุปจากโค้ด: '+(opposing?'เป้าอยู่ก่อนแนวตรงข้าม '+opposing.tf+' ที่ '+opposing.price:'ไม่มีคำอธิบายจากโมเดล')+'; RR เป็นผลจากราคา ไม่ใช่โอกาสชนะ'),origin:model.tp?'MODEL_SUMMARY':'RULE_FACTS',anchor:opposing,requiredBuffer:finite(evidence.targetBuffer),availableRoom:finite(evidence.roomAfterBuffer),unusedRoom:finite(Number.isFinite(evidence.roomAfterBuffer)?evidence.roomAfterBuffer-reward:NaN),rewardDistance:finite(reward),rewardATR:finite(a>0?reward/a:NaN),rr:finite(reward/risk),observedM15Range:finite(observedRange),observedM15Bars:valid.length},
    qualification:'Brief model findings and code-checked geometry; no win probability, new hard gate or broker-fill confirmation.'};
}

function taproSafeEvidenceCell_(value) {
  const text=String(value||'');return /^[=+@-]/.test(text)?"'"+text:text;
}

// Primary plan only. TP1 remains the wire/storage name for the single TP.
function parseAlertsFromMessage(message, symbol, tradeType, runId, structuralData, confirmationData, atr, diagnostic = {}) {
  const log = value => {
    if (/^PARSE (FAIL|REJECT):/.test(value)) diagnostic.reason = value;
    try { L(value); } catch (err) { Logger.log(value); }
  };
  const reject = reason => { log('PARSE REJECT: ' + reason); return null; };
  try {
    if (!message || !symbol) return reject('ไม่มีข้อความหรือสัญลักษณ์');

    const key = value => String(value == null ? '' : value).toLowerCase()
      .replace(/[\s_\-*–—:./\\]+/g, '');
    const esc = value => String(value).replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const keyPattern = value => String(value).trim().split(/[\s_\-–—]+/).filter(Boolean)
      .map(esc).join('[\\s_\\-–—]*');
    const aliases = {
      type: ['TypeOrder', 'Order Type', 'OrderType', 'Side', 'Direction', 'Decision', 'Recommendation', 'Action', 'Type'],
      entry: ['Entry', 'Entry Price', 'EntryPrice', 'Entry_Price', 'Price In', 'Enter', 'ราคาเข้า', 'จุดเข้า', 'จุดเริ่มต้นของการวางแผนการลงทุน'],
      sl: ['StopLoss', 'Stop Loss', 'Stop_Loss', 'SL', 'Stop Price', 'StopPrice', 'ตัดขาดทุน', 'หยุดขาดทุน', 'จุดควบคุมความเสี่ยงทางการเงิน'],
      tp1: ['TP1', 'TP 1', 'TP-1', 'TP_1', 'TakeProfit1', 'Take Profit 1', 'Target1', 'Target 1', 'ทำกำไร1', 'เป้ากำไร1', 'แนวต้าน/แนวรับที่น่าสนใจ 1', 'เป้าหมายผลตอบแทนทางการเงิน 1'],
      tp2: ['TP2', 'TP 2', 'TP-2', 'TP_2', 'TakeProfit2', 'Take Profit 2', 'Target2', 'Target 2', 'ทำกำไร2', 'เป้ากำไร2', 'แนวต้าน/แนวรับที่น่าสนใจ 2', 'เป้าหมายผลตอบแทนทางการเงิน 2'],
      tp3: ['TP3', 'TP 3', 'TP-3', 'TP_3', 'TakeProfit3', 'Take Profit 3', 'Target3', 'Target 3', 'ทำกำไร3', 'เป้ากำไร3', 'แนวต้าน/แนวรับที่น่าสนใจ 3', 'เป้าหมายผลตอบแทนทางการเงิน 3'],
      tpm: ['TPMost', 'TP Most', 'TP-Most', 'TP_Most', 'TP*Most', 'TPMax', 'BestTP', 'TakeProfitMost', 'TP เด่นสุด', 'แนวต้าน/แนวรับที่น่าสนใจ เด่นสุด', 'เป้าหมายผลตอบแทนทางการเงิน เด่นสุด']
    };

    const normalizeType = value => {
      const s = String(value == null ? '' : value).replace(/[_\-–—]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!s || /invalid|no\s*trade|งด|ไม่เข้า/i.test(s)) return null;
      if (/\b(?:buy\s*limit|limit\s*buy)\b/i.test(s)) return 'Buy Limit';
      if (/\b(?:sell\s*limit|limit\s*sell)\b/i.test(s)) return 'Sell Limit';
      if (/\b(?:buy|long)\b/i.test(s) && !/\b(?:sell|short)\b/i.test(s)) return 'Buy Limit';
      if (/\b(?:sell|short)\b/i.test(s) && !/\b(?:buy|long)\b/i.test(s)) return 'Sell Limit';
      try { return normalizeOrderType(s); } catch (err) { return null; }
    };
    const alertKind = value => {
      const k = key(value);
      if (['entry', 'entryprice', 'entrylevel', 'pricein', 'enter'].includes(k)) return 'entry';
      if (['sl', 'stop', 'stoploss', 'stopprice', 'stoplevel'].includes(k)) return 'sl';
      if (['tp1', 'takeprofit1', 'target1', 'profit1'].includes(k)) return 'tp1';
      if (['tp2', 'takeprofit2', 'target2', 'profit2'].includes(k)) return 'tp2';
      if (['tp3', 'takeprofit3', 'target3', 'profit3'].includes(k)) return 'tp3';
      if (['tpm', 'tpmost', 'tpmax', 'besttp', 'takeprofitmost'].includes(k)) return 'tpm';
      return null;
    };
    const pick = (obj, names) => {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined;
      const wanted = names.map(key), keys = Object.keys(obj);
      for (let i = 0; i < wanted.length; i++) {
        const found = keys.find(k => key(k) === wanted[i]);
        if (found !== undefined) return obj[found];
      }
      return undefined;
    };
    const numberFrom = value => {
      if (value === null || value === undefined || value === '') return NaN;
      if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
          const n = numberFrom(value[i]);
          if (Number.isFinite(n)) return n;
        }
        return NaN;
      }
      if (typeof value === 'object') {
        return numberFrom(pick(value, ['price', 'targetPrice', 'target_price', 'value', 'level', 'triggerPrice', 'trigger_price', 'number']));
      }
      const m = String(value).replace(/\u00a0/g, ' ').match(/[+-]?\d[\d.,]*(?:\s+\d[\d.,]*)?/);
      if (!m) return NaN;
      let s = m[0].replace(/\s/g, '');
      const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
      if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
      else if (comma >= 0) s = s.split(',').length === 2 && s.split(',')[1].length <= 2 ? s.replace(',', '.') : s.replace(/,/g, '');
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    };
    const textFrom = value => String(value == null ? '' : value).trim()
      .replace(/^[\s"'([{]+/, '').replace(/[\s"')]+$/, '').trim();
    const empty = () => ({ typeText: null, entry: NaN, sl: NaN, tp1: NaN, tp2: NaN, tp3: NaN, tpm: NaN });
    const merge = (to, from) => {
      if (!from) return to;
      if (!to.typeText && from.typeText) to.typeText = from.typeText;
      ['entry', 'sl', 'tp1', 'tp2', 'tp3', 'tpm'].forEach(k => {
        if (!Number.isFinite(to[k]) && Number.isFinite(from[k])) to[k] = from[k];
      });
      return to;
    };

    const raw = typeof message === 'string' ? message : JSON.stringify(message);
    const fence = String.fromCharCode(96).repeat(3);
    let text = String(raw || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\r/g, '')
      .replace(/\u00a0/g, ' ').replace(/[：]/g, ':')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
      .split(fence).join('').trim();

    const read = names => {
      const p = names.map(keyPattern).join('|');
      const re = new RegExp("(?:^|[\\n,{|;])\\s*[-*•\"'\\[\\(]*\\s*(?:" + p +
        ")(?![A-Za-z0-9])\\s*[\"']*\\s*(?::|=|\\||[-–—])?\\s*([^\\n,;}|]*)", 'i');
      const protectedText = text.replace(/(\d),(?=\d)/g, '$1\uE000');
      const m = re.exec(protectedText);
      return m ? textFrom(m[1]).replace(/\uE000/g, ',') : null;
    };

    const fromAlerts = list => {
      const out = empty();
      if (!Array.isArray(list)) return out;
      list.forEach(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return;
        const kind = alertKind(pick(item, ['alertType', 'alert_type', 'name', 'label', 'kind', 'targetType', 'field', 'type']));
        const value = pick(item, ['price', 'targetPrice', 'target_price', 'value', 'level', 'triggerPrice', 'trigger_price']);
        const price = numberFrom(value !== undefined ? value : (kind ? pick(item, [kind, kind.toUpperCase()]) : undefined));
        if (kind && Number.isFinite(price) && !Number.isFinite(out[kind])) out[kind] = price;
        const order = pick(item, ['orderType', 'order_type', 'side', 'direction', 'decision', 'recommendation', 'type']);
        if (!out.typeText && normalizeType(order)) out.typeText = textFrom(order);
      });
      return out;
    };
    const fromAlertObject = obj => {
      const out = empty();
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
      Object.keys(obj).forEach(k => {
        const kind = alertKind(k), price = numberFrom(obj[k]);
        if (kind && Number.isFinite(price) && !Number.isFinite(out[kind])) out[kind] = price;
      });
      const order = pick(obj, ['orderType', 'order_type', 'side', 'direction', 'decision', 'type']);
      if (normalizeType(order)) out.typeText = textFrom(order);
      return out;
    };
    const fromNode = node => {
      if (Array.isArray(node)) return fromAlerts(node);
      const out = empty();
      if (!node || typeof node !== 'object') return out;
      const orderKeys = aliases.type;
      for (let i = 0; i < orderKeys.length; i++) {
        const v = pick(node, [orderKeys[i]]);
        if (v !== undefined && (normalizeType(v) || /invalid|no\s*trade|งด|ไม่เข้า/i.test(String(v)))) {
          out.typeText = textFrom(v); break;
        }
      }
      [['entry', aliases.entry], ['sl', aliases.sl], ['tp1', aliases.tp1], ['tp2', aliases.tp2], ['tp3', aliases.tp3], ['tpm', aliases.tpm]]
        .forEach(([name, names]) => { const n = numberFrom(pick(node, names)); if (Number.isFinite(n)) out[name] = n; });
      const bundle = pick(node, ['TakeProfits', 'Take Profit Levels', 'Targets', 'TPs']);
      if (Array.isArray(bundle)) ['tp1', 'tp2', 'tp3'].forEach((k, i) => { const n = numberFrom(bundle[i]); if (Number.isFinite(n) && !Number.isFinite(out[k])) out[k] = n; });
      const alerts = pick(node, ['alerts', 'alert', 'signals', 'orders', 'priceAlerts']);
      if (Array.isArray(alerts)) merge(out, fromAlerts(alerts));
      else if (alerts && typeof alerts === 'object') merge(out, fromAlertObject(alerts));
      return out;
    };

    const roots = [];
    const tryJson = source => {
      let s = String(source || '').trim();
      if (!s) return;
      const firstObj = s.indexOf('{'), firstArr = s.indexOf('[');
      const start = firstObj < 0 ? firstArr : firstArr < 0 ? firstObj : Math.min(firstObj, firstArr);
      const lastObj = s.lastIndexOf('}'), lastArr = s.lastIndexOf(']');
      const end = Math.max(lastObj, lastArr);
      const candidates = [s, start >= 0 && end > start ? s.slice(start, end + 1) : ''];
      for (let i = 0; i < candidates.length; i++) {
        try { roots.push(JSON.parse(candidates[i])); return; } catch (err) {}
        try { roots.push(JSON.parse(candidates[i].replace(/,\s*([}\]])/g, '$1'))); return; } catch (err) {}
      }
    };
    const fenceRe = new RegExp(fence + '(?:json|javascript|js)?\\s*([\\s\\S]*?)' + fence, 'gi');
    let fm;
    while ((fm = fenceRe.exec(raw || '')) !== null) tryJson(fm[1]);
    tryJson(text);

    const structured = empty(), visited = new Set();
    const visit = (node, depth) => {
      if (!node || depth > 5 || typeof node !== 'object' || visited.has(node)) return;
      visited.add(node); merge(structured, fromNode(node));
      if (Array.isArray(node)) node.forEach(v => visit(v, depth + 1));
      else Object.keys(node).forEach(k => { if (node[k] && typeof node[k] === 'object') visit(node[k], depth + 1); });
    };
    roots.forEach(v => visit(v, 0));

    const textFields = empty();
    const typeValue = read(aliases.type);
    if (typeValue !== null) textFields.typeText = typeValue;
    ['entry', 'sl', 'tp1', 'tp2', 'tp3', 'tpm'].forEach(k => { textFields[k] = numberFrom(read(aliases[k])); });
    const fields = empty(); merge(fields, structured); merge(fields, textFields);

    const typeText = textFrom(fields.typeText);
    if (typeText && /invalid|no\s*trade|งด|ไม่เข้า/i.test(typeText)) return null;
    let type = normalizeType(typeText);
    if (!type) {
      const buy = /\b(?:BUY|LONG)\b/i.test(text), sell = /\b(?:SELL|SHORT)\b/i.test(text);
      if (buy === sell) { log('PARSE FAIL: order type not found or ambiguous'); return null; }
      type = buy ? 'Buy Limit' : 'Sell Limit';
      log('PARSE WARN: infer direction because TypeOrder is missing');
    }
    if (!['Buy Limit', 'Sell Limit'].includes(type)) return null;

    const isBuy = type === 'Buy Limit', sign = isBuy ? 1 : -1;
    let entry = fields.entry, sl = fields.sl, tp1 = fields.tp1, tp2 = fields.tp2, tp3 = fields.tp3, tpm = fields.tpm;
    if (![entry, sl, tp1].every(v => Number.isFinite(v) && v > 0)) {
      log('PARSE FAIL: missing/invalid core fields | type=' + type + ' entry=' + entry + ' sl=' + sl + ' tp1=' + tp1);
      return null;
    }
    const round = v => Number(String(formatDecimal(symbol, v)).replace(/,/g, ''));
    entry = round(entry); sl = round(sl); tp1 = round(tp1);
    if (![entry, sl, tp1].every(v => Number.isFinite(v) && v > 0)) return null;
    if (!(sign * (entry - sl) > 0 && sign * (tp1 - entry) > 0)) return reject('Entry/SL/TP1 อยู่ผิดด้านของ ' + type);
    const risk = Math.abs(entry - sl), rr = Math.abs(tp1 - entry) / risk, rules = taproAnalysisRules_(symbol);
    if (!taproTp1RrAllowed_(rr, rules)) {
      log('PARSE REJECT: TP1 RR ' + rr.toFixed(4) + ' violates minimum ' + rules.minTp1Rr +
        (rules.maxTp1Rr == null ? '; no fixed maximum' : '; maximum ' + rules.maxTp1Rr));
      return null;
    }
    const spot = typeof taproMt5Enabled_==='function' && taproMt5Enabled_(symbol)
      ? Number(getCurrentPrice(symbol) ?? NaN)
      : Number(getCurrentPrice(symbol) ?? structuralData?.[0]?.candles?.[0]?.c ?? confirmationData?.[0]?.candles?.[0]?.c ?? NaN);
    if (!Number.isFinite(spot) || !(spot > 0)) return reject('ไม่พบราคาปัจจุบันที่ใช้ตรวจสอบได้');
    if (!(sign * (spot - entry) > 0)) return reject(type + ' อยู่ผิดด้านของราคาปัจจุบัน: entry=' + entry + ', spot=' + spot);
    // Ignore optional targets in legacy provider replies; never create or save them.
    const definitions = [
      ['Entry', entry, isBuy ? 'less' : 'greater', 'Active', 'Entry ' + symbol],
      ['SL', sl, isBuy ? 'less' : 'greater', 'Pending', 'StopLoss ' + symbol],
      ['TP1', tp1, isBuy ? 'greater' : 'less', 'Pending', 'TP ' + symbol]
    ];
    log('PARSE OK: ' + symbol + ' ' + type + ' | E=' + entry + ' SL=' + sl + ' TP=' + tp1 + ' | structured=' + (roots.length ? 'yes' : 'no'));
    return definitions.map(([alertType, price, condition, status, msg]) => ({ type, symbol, price, message: msg, condition, alertType, runId, status }));
  } catch (err) {
    log('PARSE REJECT: ' + err.message);
    return null;
  }
}


/************************************************************
 * getSymbolSpread – NEW 07-Aug-25
 * • คืนค่าสเปรด “เฉลี่ย” ของสัญลักษณ์ (ราคาเต็ม ไม่ใช่ pip)
 * • หากไม่มีข้อมูล จะคืนค่าเริ่มต้น 0.0003 (≈ 3 pip คู่หลัก)
 ************************************************************/
function getSymbolSpread(symbol){
  const staticMap = {
    'XAUUSD': 0.45,   // เดิม 0.30 → เพิ่มกันโดนปาด
    'EURUSD': 0.00015,
    'GBPUSD': 0.00020,
    'AUDUSD': 0.00018,
    'USDJPY': 0.015,
    'BTCUSD': 15
  };
  const key = symbol.replace('/','').toUpperCase();
  return staticMap[key] ?? 0.0003;
}

/* ---------- ปรับปรุงฟังก์ชันช่วย ---------- */
function getVolatilityMultiplier(symbol, atr) {
  try {
    const currentPrice = getCurrentPrice(symbol);
    if (!currentPrice) return 1.2;
    
    const volatilityRatio = atr / currentPrice;
    if (volatilityRatio > 0.008) return 2.0;
    if (volatilityRatio > 0.005) return 1.5;
    if (volatilityRatio > 0.002) return 1.2;
    return 1.0;
  } catch (err) {
    return 1.2;
  }
}


/**
 * ตรวจสอบว่า Alert ประเภท 'Entry' ของ Run เดียวกันถูก Trigger หรือยัง
 */
function hasEntryTriggered(runId, symbol) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = rows[i][7]; 
    const currentSymbol = rows[i][2]; 
    const aAlertType = rows[i][8]; 
    const status = rows[i][6]; 

    if (
      String(currentRunId).trim() === String(runId).trim() &&
      String(currentSymbol).trim() === String(symbol).trim() &&
      aAlertType === 'Entry' &&
      status === 'Triggered'
    ) {
      return true;
    }
  }
  return false;
}

function saveAlert(data, username, modelName) {
  Logger.log("Data received: " + JSON.stringify(data));

  const sheet = getSheet();
  const { type, symbol, price, message, condition, alertType, status, runId } =
    data;

  /* ---------- ★ NEW: Pre-save validation (ไม่แตะ schema/payload) ---------- */
  /* alertType ทั้ง 6 (Entry/SL/TP1/TP2/TP3/TPMost) ยังบันทึกครบตามเดิม */
  const VALID_ALERT_TYPES = ["Entry", "SL", "TP1", "TP2", "TP3", "TPMost"];
  const problems = [];

  if (!symbol || !String(symbol).trim()) problems.push("symbol ว่าง");
  if (!runId || !String(runId).trim()) problems.push("runId ว่าง");
  if (
    !alertType ||
    VALID_ALERT_TYPES.indexOf(String(alertType).trim()) === -1
  )
    problems.push(`alertType ไม่ถูกต้อง: "${alertType}"`);
  if (!Number.isFinite(Number(price)))
    problems.push(`price ไม่ใช่ตัวเลข: "${price}"`);
  if (condition !== "greater" && condition !== "less")
    problems.push(`condition ไม่ถูกต้อง: "${condition}"`);
  if (!username || !String(username).trim()) problems.push("username ว่าง");

  if (problems.length) {
    const msg = `saveAlert VALIDATION FAILED [${symbol}/${alertType}/${runId}]: ${problems.join("; ")}`;
    Logger.log("❌ " + msg);
    try {
      L("❌ " + msg);
    } catch (e) {}
    /* throw ก่อน append → ไม่มีแถวเสียเข้าชีท, caller จัดการ error เหมือนพฤติกรรมเดิม */
    throw new Error(msg);
  }

  /* ★ NEW: structured pre-save log (ช่วย trace ย้อนหลัง) */
  try {
    L(
      `💾 PRE-SAVE: ${symbol} | ${alertType} | price=${price} | cond=${condition} | status=${status || "Pending"} | runId=${runId} | user=${username}`,
    );
  } catch (e) {}
  /* ---------- END pre-save validation ---------- */

  /* ---------- ปัดราคาให้ตรงทศนิยมก่อนบันทึก (เหมือนเดิม) ---------- */
  const roundedPrice = Number(formatDecimal(symbol, price)); // numeric
  const decimalPlaces = formatDecimal(symbol, price).split(".")[1]?.length || 0;
  const priceFormat =
    "#,##0" + (decimalPlaces ? "." + "0".repeat(decimalPlaces) : "");

  const id = `ALERT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  Logger.log("New alert ID: " + id);

  // เก็บเวลาไว้ใช้ทั้งฝั่งชีทและ analytics
  const createdAtDate = new Date(Date.now() + TIME_OFFSET_MS);

  try {
    sheet.appendRow([
      id, // A ID
      type, // B Type
      symbol, // C Symbol
      roundedPrice, // D Target Price (numeric)
      message, // E Message
      condition, // F Condition
      status || "Pending", // G Status
      runId, // H Run ID
      alertType, // I Alert Type
      username, // J Username
      createdAtDate, // K CreatedAt
      modelName, // L AI Model
    ]);
    Logger.log("Row appended to sheet");

    const lastRow = sheet.getLastRow();
    /* --- ตั้งรูปแบบตัวเลขคอลัมน์ D ตามจุดทศนิยม --- */
    sheet.getRange(lastRow, 4).setNumberFormat(priceFormat);

    /* --- ไฮไลต์แถว Entry ตามเดิม --- */
    if (String(alertType).toLowerCase() === "entry") {
      sheet
        .getRange(lastRow, 1, 1, sheet.getLastColumn())
        .setBackground("#abb9b1");
      Logger.log(`Set background color for Entry alert in row ${lastRow}`);
    }

    /* ★ ยิง Analytics เมื่อบันทึกลงชีทเรียบร้อย (payload เดิมทุก field) */
    postAnalyticsEvent({
      event: "alert_created",
      id,
      runId,
      username,
      type,
      symbol,
      alertType,
      targetPrice: roundedPrice,
      condition: condition || null,
      status: status || "Pending",
      createdAt: createdAtDate.toISOString(),
      model: modelName || null,
      sheetId: SHEET_ID,
      sheetName: sheet.getName(),
      row: lastRow,
      ts: new Date().toISOString(),
    });
  } catch (error) {
    Logger.log("Error in saveAlert: " + error.message);
    /* ยิง Analytics ฝั่ง error ด้วย (ไม่ throw ต่อ กันงานหลักล้ม) */
    postAnalyticsEvent({
      event: "alert_create_error",
      message: error.message,
      id,
      runId,
      username,
      symbol,
      alertType,
      ts: new Date().toISOString(),
    });
    throw error; // เด้ง error กลับให้ฟังก์ชันแม่จัดการ (พฤติกรรมเดิม)
  }
}

/* =========================================================
 * 1)  HELPER  : extractUsage()
 * =======================================================*/
function extractUsage(u) {
  if (!u) {
    return {
      prompt: 0,
      completion: 0,
      total: 0,
      thoughts: 0,
      cached: 0,
      raw: null
    };
  }

  // รองรับหลาย naming style เผื่อ provider/compat layer ส่งไม่เหมือนกัน
  const prompt =
    Number(u.prompt_tokens ?? u.promptTokenCount ?? u.prompt_token_count ?? 0);

  const completion =
    Number(
      u.completion_tokens ??
      u.candidates_token_count ??
      u.candidatesTokenCount ??
      u.completionTokenCount ??
      0
    );

  const total =
    Number(u.total_tokens ?? u.totalTokenCount ?? u.total_token_count ?? (prompt + completion));

  const thoughts =
    Number(
      u.completion_tokens_details?.reasoning_tokens ??
      u.thoughts_token_count ??
      u.thoughtsTokenCount ??
      0
    );

  const cached =
    Number(
      u.prompt_tokens_details?.cached_tokens ??
      u.cached_content_token_count ??
      u.cachedContentTokenCount ??
      0
    );

  return {
    prompt,
    completion,
    total,
    thoughts,
    cached,
    raw: u
  };
}

function calcCost(usage, modelId) {
  try {
    if (!usage || typeof usage !== 'object') {
      Logger.log(`⚠️ calcCost: Invalid usage object for ${modelId}`);
      return 0;
    }

    if (typeof usage.providerCost === 'number' && Number.isFinite(usage.providerCost) && usage.providerCost >= 0) {
      return usage.providerCost;
    }
    const pricing = resolveModelPricing(modelId);

    const promptTokens = Number(usage.prompt || 0);
    const completionTokens = Number(usage.completion || 0);

    const promptCost = (promptTokens / 1000) * Number(pricing.promptPrice || 0);
    const completionCost = (completionTokens / 1000) * Number(pricing.completionPrice || 0);

    const totalCost = promptCost + completionCost;

    Logger.log(
      `💰 calcCost(${modelId} → ${pricing._key}): ` +
      `prompt=${promptTokens}, completion=${completionTokens}, thoughts=${Number(usage.thoughts || 0)}, cost=$${totalCost.toFixed(4)}`
    );

    return Number(totalCost.toFixed(4));
  } catch (error) {
    Logger.log(`❌ calcCost error: ${error.message}`);
    return 0;
  }
}

/*****************************************************************
 * ➊  Cost Sheet — สร้าง-ดึงชีท “ModelCost”
 *****************************************************************/
function getCostSheet() {
  const sheetName = "ModelCost";
  const ss        = SpreadsheetApp.openById(SHEET_ID);
  let   sheet     = ss.getSheetByName(sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow([
      "Timestamp", "Model", "PromptTokens",
      "CompletionTokens", "TotalTokens", "CostUSD"
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/*****************************************************************
 * ➋  logModelCost — บันทึกต้นทุนแต่ละครั้ง + อัปเดตรวม
 *****************************************************************/
function logModelCost(modelId, usage, costUsd) {
  try {
    const sheet = getCostSheet();
    sheet.appendRow([
      new Date(), modelId,
      usage.prompt, usage.completion, usage.total,
      costUsd
    ]);

    /* ---- คำนวณยอดรวมแล้วบันทึกที่เซลล์ H1 ---- */
    const lastRow = sheet.getLastRow();
    const costs   = sheet.getRange(2, 6, lastRow - 1, 1).getValues();
    const total   = costs.reduce((s, r) => s + (+r[0] || 0), 0);
    sheet.getRange(1, 8).setValue("Total USD");
    sheet.getRange(1, 9).setValue(total).setNumberFormat("#,##0.0000");
  } catch (err) {
    Logger.log("logModelCost error: " + err.message);
  }
}

function flattenAIContent_(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.map(flattenAIContent_).filter(Boolean).join('\n').trim();
  }
  if (typeof value === 'object') {
    return flattenAIContent_(value.text ?? value.content ?? value.output_text ?? value.value);
  }
  return String(value).trim();
}

function callaiAPI(
  model,
  prompt,
  temperature = 0.30,
  top_p = 0.80,
  maxAttempts = 5,
  modelOptions = {}
) {
  const chosenModel = String(model || DEFAULT_AI_MODEL).trim();

  let apiKey, baseUrl;
  let payloadModelName = chosenModel;

  const OPENROUTER_MODEL_MAP = {
    'qwen/qwen3-max-thinking': 'qwen/qwen3-max',
    'qwen/qwen-max-thinking': 'qwen/qwen-max',
  };

  const isOpenCodeGo   = /^opencode-go\//i.test(chosenModel);
  const isQwenFamily   = /^qwen(\/|[-_])/i.test(chosenModel);
  const isThinking     = /thinking/i.test(chosenModel);
  const isGeminiDirect = /^gemini-/i.test(chosenModel);
  const isMiniMax      = /^(minimax\/)?(MiniMax-|M2-her)/i.test(chosenModel);

  if (isOpenCodeGo) {
    apiKey = OPENCODE_API_KEY;
    baseUrl = OPENCODE_GO_URL;
    payloadModelName = chosenModel.replace(/^opencode-go\//i, '');

    // OpenCode Go MiniMax ใช้ /messages ไม่ใช่ /chat/completions
    if (/^minimax-m2\.[57]$/i.test(payloadModelName)) {
      throw new Error(
        `OpenCode Go model "${chosenModel}" ต้องใช้ /messages endpoint — โค้ดนี้ยังรองรับเฉพาะ /chat/completions`
      );
    }
  }
  else if (isGeminiDirect) {
    apiKey = GEMINI_API_KEY;
    baseUrl = GEMINI_URL;
    payloadModelName = chosenModel;
  }
  else if (isQwenFamily && isThinking) {
    apiKey = BASS_API_KEY;
    baseUrl = BASS_URL;
    payloadModelName = OPENROUTER_MODEL_MAP[chosenModel] || chosenModel;

    if (!payloadModelName.includes('/')) {
      payloadModelName = `qwen/${payloadModelName}`;
    }
  }
  else if (/^(x-ai\/)?grok-\d/i.test(chosenModel)) {
    apiKey = GROK_API_KEY;
    baseUrl = GROK_URL;
  }
  else if (/^qwen/i.test(chosenModel)) {
    apiKey = QWEN_API_KEY;
    baseUrl = QWEN_URL;
    payloadModelName = chosenModel.replace(/^qwen\//i, '');
  }
  else if (isMiniMax) {
    apiKey = MINIMAX_API_KEY;
    baseUrl = MINIMAX_URL;
    payloadModelName = chosenModel.replace(/^minimax\//i, '');
  }
  else if (/^openai\/gpt-5($|[\/-])/.test(chosenModel)) {
    apiKey = OPENROUTER_API_KEY;
    baseUrl = OPENROUTER_URL;
  }
  else if (!chosenModel.includes('/')) {
    apiKey = OPENAI_API_KEY;
    baseUrl = OPENAI_URL;
  }
  else {
    apiKey = BASS_API_KEY;
    baseUrl = BASS_URL;
  }

  if (!apiKey) {
    throw new Error('API_KEY not set for model ' + chosenModel);
  }

  let finalMaxTokens = getSafeMaxTokens(chosenModel);

  const isDashScopeQwen =
    /^qwen/i.test(chosenModel) &&
    !(isQwenFamily && isThinking) &&
    String(baseUrl).includes('dashscope');

  if (isDashScopeQwen) {
    finalMaxTokens = Math.min(finalMaxTokens, 8000);
  }

  if (isMiniMax) {
    finalMaxTokens = Math.min(finalMaxTokens, 16000);
  }

  if (isOpenCodeGo) {
    finalMaxTokens = Math.min(finalMaxTokens, 16000);
  }

  const url = `${baseUrl}/chat/completions`;
  const gemini38 = taproIsGemini38_(chosenModel, baseUrl);
  const gpt61SolPro = typeof taproIsGpt61SolPro_ === 'function' && taproIsGpt61SolPro_(chosenModel, baseUrl);
  const profiledModel = gemini38 || gpt61SolPro;
  if (gemini38) maxAttempts = Math.min(maxAttempts, taproGemini38Profile_().maxAttempts);
  if (gpt61SolPro) maxAttempts = Math.min(maxAttempts, taproGpt61SolProProfile_().maxAttempts);

  let lastError = null;
  let totalUsage = { prompt: 0, completion: 0, total: 0, thoughts: 0, cached: 0 };
  let attempts = 0;
  const requestStartedAt = Date.now();

  while (attempts < maxAttempts) {
    // Do not start a second paid Pro call after a slow first attempt.
    if (gpt61SolPro && attempts > 0 && Date.now() - requestStartedAt >= taproGpt61SolProProfile_().retryWindowMs) break;
    attempts++;

    // ★ CHANGED: คง temperature/top_p คงที่ทุก attempt
    // เดิม: t = temperature + (attempts-1)*0.10 → ทำให้ retry รอบหลังสุ่มมากขึ้น (output drift)
    const t = temperature;
    const p = top_p;

    const payload = {
      model: payloadModelName,
      messages: [
        {
          role: 'system',
          content: 'You are an elite Forex/Crypto technical analyst with 15+ years of experience.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: t,
      top_p: p,
      max_tokens: finalMaxTokens
    };

    const isOpenRouterGeminiFlash =
      /openrouter\.ai/i.test(String(baseUrl || '')) &&
      String(chosenModel || '').toLowerCase().indexOf('google/gemini-') === 0 &&
      String(chosenModel || '').toLowerCase().indexOf('flash') >= 0;

    if (isOpenRouterGeminiFlash) {
      payload.reasoning = { effort: 'low' };
      payload.max_completion_tokens = finalMaxTokens;
      delete payload.max_tokens;
    }
    const modelProfile = gemini38 ? taproConfigureGemini38_(payload, prompt, modelOptions) :
      gpt61SolPro ? taproConfigureGpt61SolPro_(payload, prompt, modelOptions) : null;

    const headers = {
      'Authorization': `Bearer ${apiKey}`
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    };

    try {
      Logger.log(
        `➡️ callaiAPI: chosenModel=${chosenModel} | route=${baseUrl} | payloadModel=${payloadModelName} | attempt=${attempts} | temp=${profiledModel ? 'provider-default' : t} | profile=${modelProfile?.version || 'legacy'} | effort=${modelProfile?.effort || 'provider-default'} | max_tokens=${payload.max_tokens || payload.max_completion_tokens}`
      );

      const res = UrlFetchApp.fetch(url, options);
      const code = res.getResponseCode();
      const contentText = res.getContentText();
      if (gpt61SolPro && code >= 400 && code < 500 && code !== 408 && code !== 429) {
        lastError = 'GPT61_SOL_PRO_HTTP_' + code;
        break; // Includes malformed error bodies; do not repeat configuration/auth errors.
      }
      const data = JSON.parse(contentText || '{}');

      if (data.error || (data.code && data.message)) {
        const errMsg = data.message || data.error?.message || JSON.stringify(data);
        if (profiledModel && code >= 400 && code < 500 && code !== 408 && code !== 429) {
          lastError = `API Error (${code}): ${errMsg}`;
          break;
        }
        throw new Error(`API Error (${code}): ${errMsg}`);
      }

      const usage = extractUsage(data.usage);

      const reportedCost = data.usage?.cost;
      const attemptCost = typeof reportedCost === 'number' && Number.isFinite(reportedCost) && reportedCost >= 0
        ? reportedCost : calcCost(usage, chosenModel);
      totalUsage.providerCost = (totalUsage.providerCost || 0) + attemptCost;
      totalUsage.prompt += usage.prompt;
      totalUsage.completion += usage.completion;
      totalUsage.total += usage.total;
      totalUsage.thoughts += usage.thoughts;
      totalUsage.cached += usage.cached;

      Logger.log('📊 rawUsage=' + JSON.stringify(data.usage || {}));
      Logger.log(
        `🧠 usageParsed: prompt=${usage.prompt}, completion=${usage.completion}, total=${usage.total}, thoughts=${usage.thoughts}, cached=${usage.cached}`
      );

      if (code === 200 && data.choices?.length) {
              const choice = data.choices[0] || {};
      const message = choice.message || {};
      const content = flattenAIContent_(
        message.content ?? choice.text ?? data.output_text ?? message.output_text
      );

      const reasoningTokens =
        data.usage?.completion_tokens_details?.reasoning_tokens || 0;
      Logger.log(
        `📝 AI response chars=${content.length}, finish_reason=${choice.finish_reason || 'n/a'}, reasoning_tokens=${reasoningTokens}`
      );

      if (gpt61SolPro && (message.refusal || choice.error || (choice.finish_reason && choice.finish_reason !== 'stop'))) {
        lastError = message.refusal ? 'GPT61_SOL_PRO_REFUSAL' : 'GPT61_SOL_PRO_INCOMPLETE_RESPONSE';
        break; // Never treat a refusal/truncated answer as a plan or rebill it automatically.
      }
      validateAIChoice_(choice);
      if (!content) {
        lastError =
          `HTTP ${code}: empty final content (finish_reason=${choice.finish_reason || 'n/a'}, reasoning_tokens=${reasoningTokens})`;
        Logger.log(`⚠️ callaiAPI: ${lastError}`);
        if (gpt61SolPro) break;
        continue;
      }
      const structuredDecision = modelProfile?.structured ?
        (gpt61SolPro ? taproValidateGpt61SolProOutput_(content, modelProfile.input) : taproValidateGemini38Output_(content, modelProfile.input)) : null;

        const cost = calcCost(totalUsage, chosenModel);
        logModelCost(chosenModel, totalUsage, cost);

        return {
          content: content,
          usage: totalUsage,
          cost: cost,
          attempts: attempts,
          temperature_used: profiledModel ? null : t,
          top_p_used: profiledModel ? null : p,
          model_profile: modelProfile?.version || null,
          reasoning_effort: modelProfile?.effort || null,
          structured_output: modelProfile?.structured || false,
          model_reason_code: structuredDecision?.ReasonCode || null,
          model_setup_mode: structuredDecision?.SetupMode || null,
          model_level_assessments: taproReadLevelAssessments_(structuredDecision || content)
        };
      }

      lastError = `HTTP ${code}: No choices returned`;
    } catch (err) {
      lastError = err.message;
      Logger.log(`⚠️ callaiAPI attempt ${attempts} failed for ${chosenModel}: ${lastError}`);
      if (gpt61SolPro && /^GPT61_SOL_PRO_/.test(String(lastError))) break;
      if (gpt61SolPro && attempts < maxAttempts) Utilities.sleep(750);
    }
  }

  return {
    content: null,
    usage: totalUsage,
    cost: calcCost(totalUsage, chosenModel),
    attempts: attempts,
    error: lastError || 'Unknown error',
    model_profile: gemini38 ? taproGemini38Profile_().version : gpt61SolPro ? taproGpt61SolProProfile_().version : null,
    reasoning_effort: gemini38 ? (modelOptions.effort || taproGemini38Profile_().effort) :
      gpt61SolPro ? (modelOptions.effort || taproGpt61SolProProfile_().effort) : null
  };
}


function estimateUsageFromPrompt(prompt, modelId) {
  // ประมาณ tokens จากความยาวข้อความ (1 token ≈ 4 characters)
  const systemMessage = "You are an elite Forex/Crypto technical analyst with 15+ years of experience.";
  const totalChars = (systemMessage + prompt).length;
  const estimatedPromptTokens = Math.ceil(totalChars / 4);
  
  return {
    prompt: estimatedPromptTokens,
    completion: 0, // ไม่ทราบ completion
    total: estimatedPromptTokens
  };
}

/************************************************************
 * Average True Range (ATR)
 ************************************************************/
function calculateATR(candles, period = 14) {
  if (!candles || candles.length < period + 1) return null;

  let trueRanges = [];
  for (let i = 0; i < period; i++) {
    const curr = candles[i];
    const prev = candles[i + 1];
    if (!prev) break;
    const highLow   = curr.h - curr.l;
    const highClose = Math.abs(curr.h - prev.c);
    const lowClose  = Math.abs(curr.l - prev.c);
    trueRanges.push(Math.max(highLow, highClose, lowClose));
  }
  const atr = trueRanges.reduce((sum, v) => sum + v, 0) / trueRanges.length;
  return atr;
}

function getAdaptiveATR(symbol, tradeType, period, lookback) {
  period = period || 14;
  lookback = lookback || 10;

  var sym = String(symbol || '').toUpperCase().replace('/', '');
  var type = String(tradeType || '').toLowerCase().trim();

  if (!type) {
    type = (sym.indexOf('XAU') !== -1) ? 'daytrade' : 'daytrade';
  }

  var tfMap = {
    scalping: [
      { tf: '1m',  weight: 0.55 },
      { tf: '5m',  weight: 0.45 }
    ],
    daytrade: [
      { tf: '5m',  weight: 0.55 },
      { tf: '15m', weight: 0.45 }
    ],
    swingtrade: [
      { tf: '1h',  weight: 0.55 },
      { tf: '4h',  weight: 0.45 }
    ]
  };

  var pack = tfMap[type] || tfMap.daytrade;
  var parts = [];

  for (var p = 0; p < pack.length; p++) {
    var item = pack[p];

    // ★ CHANGED: ใช้เฉพาะแท่งที่ปิดแล้ว (กัน ATR เต้นจากแท่งกำลังก่อตัว)
    var data = (typeof getAnalysisDataCached === 'function')
      ? getAnalysisDataCached(symbol, item.tf)
      : getForexDataCached(symbol, item.tf);

    if (!data || !data.candles || data.candles.length < (period + lookback + 2)) {
      continue;
    }

    var atrList = [];
    for (var i = 0; i < lookback; i++) {
      var sub = data.candles.slice(i);
      var atr = calculateATR(sub, period);
      if (atr && atr > 0) atrList.push(atr);
    }

    if (atrList.length < Math.max(3, Math.floor(lookback * 0.6))) {
      continue;
    }

    atrList.sort(function(a, b) { return a - b; });

    var median;
    if (atrList.length % 2 === 1) {
      median = atrList[(atrList.length - 1) / 2];
    } else {
      var mid = atrList.length / 2;
      median = (atrList[mid - 1] + atrList[mid]) / 2;
    }

    parts.push({
      value: median,
      weight: item.weight
    });
  }

  if (!parts.length) return null;

  var weightedSum = 0;
  var totalWeight = 0;

  for (var j = 0; j < parts.length; j++) {
    weightedSum += parts[j].value * parts[j].weight;
    totalWeight += parts[j].weight;
  }

  return totalWeight > 0 ? (weightedSum / totalWeight) : null;
}


function autoDetectTradeType(symbol) {
  try {
    var sym = String(symbol || '').toUpperCase().replace('/', '');
    var props = PropertiesService.getScriptProperties();
    var forceXau = String(props.getProperty('FORCE_TRADE_TYPE_XAU') || '').toLowerCase().trim();

    if (sym.indexOf('XAU') !== -1) {
      if (['scalping', 'daytrade', 'swingtrade'].indexOf(forceXau) !== -1) {
        return forceXau;
      }
      return 'daytrade';
    }

    var atrScalp = getAdaptiveATR(symbol, 'scalping', 14, 8);
    var atrDay   = getAdaptiveATR(symbol, 'daytrade', 14, 8);
    var atrSwing = getAdaptiveATR(symbol, 'swingtrade', 14, 8);

    if (!atrDay && atrScalp) return 'scalping';
    if (!atrDay && atrSwing) return 'swingtrade';
    if (!atrDay) return 'daytrade';

    if (atrSwing && (atrSwing / atrDay) > 4.2) return 'swingtrade';
    if (atrScalp && (atrDay / atrScalp) < 2.2) return 'scalping';

    return 'daytrade';
  } catch (e) {
    Logger.log('autoDetectTradeType error: ' + e.message);
    return 'daytrade';
  }
}

function generateRiskFactorsFromContext(symbol, trendStrength, volatilityRegime) {
  const risks = [];
  
  // ตรวจสอบความแข็งแรงของเทรนด์
  if (trendStrength < 5) {
    risks.push('⚠️ Weak trend - ระวัง sideways movement');
  }
  
  // ตรวจสอบความผันผวน
  if (volatilityRegime.includes('Low')) {
    risks.push('⚠️ Low volatility - ระวังการเคลื่อนไหวช้า');
  } else if (volatilityRegime.includes('High')) {
    risks.push('⚠️ High volatility - ระวัง false breakouts');
  }
  
  // ตรวจสอบข่าวสำคัญ (ใช้ฟังก์ชันที่มีอยู่)
  if (typeof isHighImpactWindow === 'function') {
    if (isHighImpactWindow(symbol, 2)) {
      risks.push('⚠️ High-impact news ใน 2 ชั่วโมงข้างหน้า');
    }
  }
  
  // ตรวจสอบเวลาทำการ
  if (!isWithinOperationalHours()) {
    risks.push('⚠️ นอกเวลาทำการหลัก - ระวัง liquidity ต่ำ');
  }
  
  return risks.length > 0 ? risks.join('\n') : 'No significant risks identified';
}


/**
 * วิเคราะห์ Market Structure
 */
function analyzeMarketStructure(structuralData, confirmationData) {
  if (!structuralData.length || !confirmationData.length) {
    return { trend: 'Undefined', structure: 'Unclear' };
  }

  const structuralCandles = structuralData[0].candles.slice(0, 20);
  const confirmCandles = confirmationData[0].candles.slice(0, 10);

  const structuralTrend = analyzeTrendDirection(structuralCandles);
  const confirmTrend = analyzeTrendDirection(confirmCandles);

  const structure = analyzeStructurePattern(structuralCandles);

  return {
    trend: structuralTrend === confirmTrend ? structuralTrend : 'Mixed',
    structure: structure,
    alignment: structuralTrend === confirmTrend
  };
}

/**
 * วิเคราะห์รูปแบบโครงสร้าง
 */
function analyzeStructurePattern(candles) {
  if (!candles || candles.length < 10) return 'Unclear';

  const highs = candles.slice(0, 10).map(c => c.h);
  const lows = candles.slice(0, 10).map(c => c.l);

  const highTrend = calculateLinearTrend(highs);
  const lowTrend = calculateLinearTrend(lows);

  if (highTrend > 0.001 && lowTrend > 0.001) return 'Higher Highs & Higher Lows';
  if (highTrend < -0.001 && lowTrend < -0.001) return 'Lower Highs & Lower Lows';
  if (Math.abs(highTrend) < 0.001 && Math.abs(lowTrend) < 0.001) return 'Consolidation';
  return 'Mixed Structure';
}

/**
 * คำนวณเทรนด์เชิงเส้น
 */
function calculateLinearTrend(values) {
  if (values.length < 2) return 0;

  const n = values.length;
  const sumX = (n * (n - 1)) / 2;
  const sumY = values.reduce((sum, val) => sum + val, 0);
  const sumXY = values.reduce((sum, val, i) => sum + (i * val), 0);
  const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  return slope / (sumY / n);
}

function checkTrendAlignment(alerts, marketStructure, primaryTrend = null) {
  const entry = alerts && alerts.find(a => a.alertType === 'Entry');
  if (!entry) return { ok: false, pts: 0, reasons: ['Missing Entry'] };

  const side = normalizeEntrySideFromType(entry.type);
  if (side === 'none') return { ok: false, pts: 0, reasons: ['Unknown entry side'] };

  const htfTrend = String(primaryTrend?.trend || 'Neutral');
  const htfStrength = Number(primaryTrend?.strength || 0);

  // strong HTF = ให้ "prefer" ตามเทรนด์ แต่ไม่ hard fail
  if ((htfTrend === 'Bullish' || htfTrend === 'Bearish') && htfStrength >= PRIMARY_TREND_STRONG) {
    const aligned = (
      (htfTrend === 'Bullish' && side === 'buy') ||
      (htfTrend === 'Bearish' && side === 'sell')
    );

    return aligned
      ? { ok: true, pts: 5, reasons: [] }
      : {
          ok: true,
          pts: 1,
          reasons: [`Counter-trend against strong HTF ${htfTrend} — allow with heavy penalty`]
        };
  }

  // moderate / fallback = ใช้ market structure ช่วย
  const trend = String(marketStructure?.trend || 'Undefined');
  let wanted = 'none';

  if (trend === 'Bullish') wanted = 'buy';
  else if (trend === 'Bearish') wanted = 'sell';

  const dirIsWithTrend =
    (wanted === 'buy' && side === 'buy') ||
    (wanted === 'sell' && side === 'sell');

  if (wanted === 'none') {
    return { ok: true, pts: 2, reasons: ['Market mixed/sideways – trend points limited'] };
  }

  if (dirIsWithTrend) {
    return { ok: true, pts: 4, reasons: [] };
  }

  return {
    ok: true,
    pts: 2,
    reasons: [`Counter-trend setup against ${trend} structure — soft penalty`]
  };
}

function findConfluenceZones(keyLevels, fibLevels, currentPrice, atr) {
  if (!keyLevels || !fibLevels || !atr) {
    return [
      { price: currentPrice || 0, strength: 5, significance: 'Current Price Level', components: [] }
    ];
  }
  
  const confluenceZones = [];
  const tolerance = atr * 0.25; // ความใกล้เคียงสำหรับการรวมกลุ่ม
  
  // รวม Key Levels และ Fib Levels โดยกรองเฉพาะที่มีคุณภาพ
  const qualityKeyLevels = keyLevels
    .filter(k => k.strength >= 6)
    .slice(0, 8)
    .map(k => ({ 
      price: k.price, 
      type: 'KeyLevel', 
      strength: k.strength,
      description: `${k.type} (${k.strength}/10)`,
      weight: k.strength
    }));
  
  const qualityFibLevels = fibLevels
    .filter(f => f.significance >= 4)
    .slice(0, 6)
    .map(f => ({ 
      price: f.price, 
      type: 'Fibonacci', 
      strength: f.significance,
      description: `${f.level} ${f.type} (${f.significance}/10)`,
      weight: f.significance
    }));
  
  const allLevels = [...qualityKeyLevels, ...qualityFibLevels];
  
  // หา Confluence (จุดที่มีหลาย Level มาบรรจบ)
  const processedIndices = new Set();
  
  allLevels.forEach((level1, i) => {
    if (processedIndices.has(i)) return;
    
    const nearbyLevels = [];
    const nearbyIndices = [i];
    
    allLevels.forEach((level2, j) => {
      if (i !== j && !processedIndices.has(j)) {
        const distance = Math.abs(level1.price - level2.price);
        if (distance <= tolerance) {
          nearbyLevels.push(level2);
          nearbyIndices.push(j);
        }
      }
    });
    
    // คำนวณค่าเฉลี่ยถ่วงน้ำหนัก
    const totalWeight = level1.weight + nearbyLevels.reduce((sum, l) => sum + l.weight, 0);
    const weightedPrice = (level1.price * level1.weight + 
                          nearbyLevels.reduce((sum, l) => sum + (l.price * l.weight), 0)) / totalWeight;
    
    // คำนวณความแข็งแรงรวม
    let confluenceStrength = totalWeight;
    
    // โบนัสสำหรับ confluence ที่มีทั้ง Key Level และ Fib Level
    const hasKeyLevel = [level1, ...nearbyLevels].some(l => l.type === 'KeyLevel');
    const hasFibLevel = [level1, ...nearbyLevels].some(l => l.type === 'Fibonacci');
    if (hasKeyLevel && hasFibLevel) {
      confluenceStrength += 3;
    }
    
    // โบนัสสำหรับจำนวน components
    if (nearbyLevels.length >= 2) {
      confluenceStrength += 2;
    } else if (nearbyLevels.length >= 1) {
      confluenceStrength += 1;
    }
    
    confluenceZones.push({
      price: weightedPrice,
      strength: Math.min(15, confluenceStrength), // จำกัดไม่เกิน 15
      components: [level1, ...nearbyLevels],
      significance: confluenceStrength >= 12 ? 'Major Confluence' : 
                   confluenceStrength >= 8 ? 'Strong Confluence' : 'Minor Confluence',
      componentCount: nearbyLevels.length + 1,
      hasKeyLevel: hasKeyLevel,
      hasFibLevel: hasFibLevel
    });
    
    // ทำเครื่องหมายว่าประมวลผลแล้ว
    nearbyIndices.forEach(idx => processedIndices.add(idx));
  });
  
  // เรียงตามความแข็งแรงและกรองที่ซ้ำ
  return confluenceZones
    .filter(zone => zone.strength >= 6) // เอาเฉพาะที่แข็งแรงพอ
    .sort((a, b) => {
      // เรียงตามความแข็งแรงก่อน แล้วตามจำนวน components
      if (b.strength !== a.strength) return b.strength - a.strength;
      return b.componentCount - a.componentCount;
    })
    .slice(0, 8); // เอาแค่ 8 อันดับแรก
}

function calculateSwingStrength(candles, index, type) {
  const current = candles[index];
  let strength = 1;
  
  // ขนาดของ swing
  const range = Math.abs(current.h - current.l);
  const avgRange = calculateAverageRange(candles, index, 10);
  if (range > avgRange * 1.5) strength += 2;
  
  // ระยะห่างจากราคาปัจจุบัน
  const currentPrice = candles[0].c;
  const distance = Math.abs(current.c - currentPrice);
  const priceRange = Math.abs(candles[0].h - candles[candles.length - 1].l);
  if (distance < priceRange * 0.3) strength += 1; // ใกล้ราคาปัจจุบัน
  
  // อายุของ swing
  if (index < 20) strength += 1; // swing ใหม่
  
  return strength;
}
function calculateSwingRelevance(high, low, currentPrice) {
  let relevance = 0;
  
  // ระยะห่างจากราคาปัจจุบัน
  const highDist = Math.abs(high.price - currentPrice);
  const lowDist = Math.abs(low.price - currentPrice);
  const minDist = Math.min(highDist, lowDist);
  const range = Math.abs(high.price - low.price);
  
  // swing ที่ราคาปัจจุบันอยู่ในช่วงได้คะแนนสูง
  if (currentPrice >= Math.min(high.price, low.price) && 
      currentPrice <= Math.max(high.price, low.price)) {
    relevance += 5;
  } else {
    relevance += Math.max(0, 3 - (minDist / range));
  }
  
  // ขนาดของ swing
  relevance += Math.min(3, range / (currentPrice * 0.01));
  
  // ความใหม่
  const avgIndex = (high.index + low.index) / 2;
  relevance += Math.max(0, 2 - (avgIndex / 50));
  
  return relevance;
}

function generateRiskFactors(symbol, context, session) {
  const risks = [];
  
  if (session.includes('Low Volatility')) {
    risks.push('⚠️ Low volatility session - ระวังการเคลื่อนไหวช้า');
  }
  
  if (context.trendStrength < 5) {
    risks.push('⚠️ Weak trend - ระวัง sideways movement');
  }
  
  // เพิ่มการตรวจสอบข่าวสำคัญ
  const upcomingNews = getUpcomingNews(symbol, 2);
  if (upcomingNews.length > 0) {
    risks.push(`⚠️ High-impact news ใน 2 ชั่วโมงข้างหน้า: ${upcomingNews.length} events`);
  }
  
  return risks.join('\n');
}

function atrPercentile(candles, period = 14, lookback = 100) {
  if (!candles || candles.length < lookback + period) return 0.5;

  const currentATR = calculateATR(candles, period);
  if (!currentATR || currentATR <= 0) return 0.5;

  const hist = [];
  for (let i = 1; i <= lookback; i++) {
    const v = calculateATR(candles.slice(i), period);
    if (v && v > 0) hist.push(v);
  }

  if (!hist.length) return 0.5;

  const lessOrEqual = hist.filter(v => v <= currentATR).length;
  return lessOrEqual / hist.length;
}

/************************************************************
 * REPLACE: checkSimpleATR(alerts, atr, symbol, tradeType, entryCandles)
 * ตรวจว่า SL ไม่แคบเกิน / ไม่กว้างเกิน เมื่อเทียบ ATR
 ************************************************************/
function checkSimpleATR(alerts, atr, symbol, tradeType, entryCandles) {
  const entryObj = alerts.find(a => a.alertType === 'Entry');
  const slObj    = alerts.find(a => a.alertType === 'SL');

  if (!entryObj || !slObj || !atr || atr === 0) {
    return { ok: false, pts: 0, reason: 'ATR/Entry/SL ไม่ครบ' };
  }

  const S = String(symbol || '').toUpperCase();
  const isXAU = S.includes('XAU');
  const pct = (typeof atrPercentile === 'function') ? atrPercentile(entryCandles) : 0.5;
  const slDist = Math.abs(Number(entryObj.price) - Number(slObj.price));
  const mult = slDist / Number(atr);

  let minAllowed, maxAllowed, sweetMin, sweetMax;

  if (String(tradeType || '').toLowerCase() === 'daytrade' && isXAU) {
    minAllowed = 0.65;
    maxAllowed = 4.50;
    sweetMin   = 0.95;
    sweetMax   = 2.80;
  }
  else if (String(tradeType || '').toLowerCase() === 'daytrade') {
    minAllowed = 0.45;
    maxAllowed = 4.00;
    sweetMin   = 0.75;
    sweetMax   = 2.40;
  }
  else {
    const base = ATR_RULES[tradeType] || { min: 0.50, max: 6.00 };
    minAllowed = Math.max(0.35, Number(base.min || 0.50));
    maxAllowed = Math.min(6.00, Number(base.max || 6.00));
    sweetMin   = minAllowed * 1.25;
    sweetMax   = maxAllowed * 0.55;
  }

  if (pct > 0.80) {
    maxAllowed += 0.35;
    sweetMax += 0.20;
  }
  else if (pct < 0.20) {
    minAllowed = Math.max(0.30, minAllowed - 0.10);
    sweetMin = Math.max(minAllowed, sweetMin - 0.10);
  }

  let pts = 0;
  const ok = (mult >= minAllowed && mult <= maxAllowed);

  if (mult >= sweetMin && mult <= sweetMax) {
    pts = 20;
  }
  else if (ok && mult < sweetMin) {
    const t = (mult - minAllowed) / Math.max(1e-9, (sweetMin - minAllowed));
    pts = 10 + (t * 8);
  }
  else if (ok && mult > sweetMax) {
    const t = (maxAllowed - mult) / Math.max(1e-9, (maxAllowed - sweetMax));
    pts = 8 + (t * 8);
  }
  else {
    pts = 0;
  }

  pts = Math.round(Math.max(0, Math.min(20, pts)));

  Logger.log(
    `ATR-QC primary TP1 → SL=${mult.toFixed(2)}xATR | ` +
    `sweet=${sweetMin.toFixed(2)}–${sweetMax.toFixed(2)} | ` +
    `allowed=${minAllowed.toFixed(2)}–${maxAllowed.toFixed(2)} | pts=${pts}/20`
  );

  return { ok, pts, mult, minAllowed, maxAllowed };
}

function sendToSlack(message, title, colorHex) {
  const webhook = PropertiesService.getScriptProperties().getProperty(
    "SLACK_WEBHOOK_PREALERT",
  );
  if (!webhook) {
    Logger.log(
      "❌ Slack Webhook URL not set (Script Property: SLACK_WEBHOOK_PREALERT)",
    );
    return;
  }

  // กำหนดค่าเริ่มต้น
  const headerText = title || "📊 Trading Alert";
  const sidebarColor = colorHex || "#1f2937";

  // วิเคราะห์ประเภทข้อความเพื่อกำหนดสีและไอคอน
  const messageType = analyzeMessageType(message);
  const { emoji, color, priority } = getMessageStyle(messageType);

  // แยกข้อมูลจากข้อความ
  const parsedData = parseMessageContent(message);

  // สร้าง Blocks ตามประเภทข้อความ
  let blocks = [];

  // Header Block
  blocks.push({
    type: "header",
    text: {
      type: "plain_text",
      text: `${emoji} ${headerText}`,
      emoji: true,
    },
  });

  blocks.push({ type: "divider" });

  // เลือกรูปแบบการแสดงผลตามประเภท
  if (messageType === "analysis") {
    blocks = blocks.concat(createAnalysisBlocks(parsedData, message));
  } else if (messageType === "error") {
    blocks = blocks.concat(createErrorBlocks(parsedData, message));
  } else if (messageType === "success") {
    blocks = blocks.concat(createSuccessBlocks(parsedData, message));
  } else {
    blocks = blocks.concat(createGeneralBlocks(parsedData, message));
  }

  // Footer Block
  blocks.push({ type: "divider" });
  blocks.push({
    type: "context",
    elements: [
      {
        type: "mrkdwn",
        text: `⏰ ${new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} | Priority: ${priority}`,
      },
    ],
  });

  const payload = {
    text: headerText,
    blocks: blocks,
    attachments: [
      {
        color: color,
        blocks: [],
      },
    ],
  };

  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };

  try {
    const res = UrlFetchApp.fetch(webhook, options);
    Logger.log(
      `✅ Slack sent successfully (${res.getResponseCode()}): ${headerText}`,
    );
  } catch (err) {
    Logger.log("❌ Slack send error: " + err.message);
  }
}

function analyzeMessageType(message) {
  if (message.includes('TypeOrder') && message.includes('Entry') && message.includes('TP')) {
    return 'analysis';
  } else if (message.includes('❌') || message.includes('Error') || message.includes('ไม่ผ่าน')) {
    return 'error';
  } else if (message.includes('✅') || message.includes('สำเร็จ') || message.includes('ผ่าน')) {
    return 'success';
  } else if (message.includes('⏸️') || message.includes('งด') || message.includes('รอ')) {
    return 'warning';
  }
  return 'general';
}
function getMessageStyle(messageType) {
  const styles = {
    analysis: { emoji: '📊', color: '#36C5F0', priority: 'HIGH' },
    success: { emoji: '✅', color: '#2EB67D', priority: 'NORMAL' },
    error: { emoji: '❌', color: '#E01E5A', priority: 'URGENT' },
    warning: { emoji: '⚠️', color: '#ECB22E', priority: 'MEDIUM' },
    general: { emoji: '💬', color: '#1f2937', priority: 'LOW' }
  };
  return styles[messageType] || styles.general;
}
function parseMessageContent(message) {
  const data = {};
  
  // ดึงข้อมูลการเทรด
  const symbolMatch = message.match(/([A-Z]{3}\/[A-Z]{3}|[A-Z]{6})/);
  const typeOrderMatch = message.match(/TypeOrder\s*:\s*(.+)/);
  const entryMatch = message.match(/Entry\s*:\s*([\d.]+)/);
  const stopLossMatch = message.match(/StopLoss\s*:\s*([\d.]+)/);
  const tp1Match = message.match(/TP1\s*:\s*([\d.]+)/);
  const tp2Match = message.match(/TP2\s*:\s*([\d.]+)/);
  const tp3Match = message.match(/TP3\s*:\s*([\d.]+)/);
  const tpMostMatch = message.match(/TPMost\s*:\s*([\d.]+)/);
  const modelMatch = message.match(/Model:\s*(.+?)(?:\s*\||$)/);
  const costMatch = message.match(/Cost:\s*\$?([\d.]+)/);
  
  if (symbolMatch) data.symbol = symbolMatch[1];
  if (typeOrderMatch) data.typeOrder = typeOrderMatch[1].trim();
  if (entryMatch) data.entry = parseFloat(entryMatch[1]);
  if (stopLossMatch) data.stopLoss = parseFloat(stopLossMatch[1]);
  if (tp1Match) data.tp1 = parseFloat(tp1Match[1]);
  if (tp2Match) data.tp2 = parseFloat(tp2Match[1]);
  if (tp3Match) data.tp3 = parseFloat(tp3Match[1]);
  if (tpMostMatch) data.tpMost = parseFloat(tpMostMatch[1]);
  if (modelMatch) data.model = modelMatch[1].trim();
  if (costMatch) data.cost = parseFloat(costMatch[1]);
  
  return data;
}
function createAnalysisBlocks(data, message) {
  const blocks = [];
  
  // Trading Summary Section
  if (data.symbol && data.typeOrder) {
    blocks.push({
      type: 'section',
      fields: [
        {
          type: 'mrkdwn',
          text: `*📈 Symbol:*\n${data.symbol}`
        },
        {
          type: 'mrkdwn',
          text: `*📋 Order Type:*\n${data.typeOrder}`
        }
      ]
    });
  }
  
  // Price Levels Section
  if (data.entry || data.stopLoss) {
    const priceFields = [];
    
    if (data.entry) {
      priceFields.push({
        type: 'mrkdwn',
        text: `*🎯 Entry:*\n\`${data.entry}\``
      });
    }
    
    if (data.stopLoss) {
      priceFields.push({
        type: 'mrkdwn',
        text: `*🛑 Stop Loss:*\n\`${data.stopLoss}\``
      });
    }
    
    blocks.push({
      type: 'section',
      fields: priceFields
    });
  }
  
  // Take Profit Levels
  if (data.tp1 || data.tp2 || data.tp3 || data.tpMost) {
    let tpText = '*🎯 Take Profit Levels:*\n';
    
    if (data.tp1) tpText += `• TP1: \`${data.tp1}\`\n`;
    if (data.tp2) tpText += `• TP2: \`${data.tp2}\`\n`;
    if (data.tp3) tpText += `• TP3: \`${data.tp3}\`\n`;
    if (data.tpMost) tpText += `• TP Most: \`${data.tpMost}\`\n`;
    
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: tpText.trim()
      }
    });
  }
  
  // AI Analysis Section
  const aiSections = extractAIAnalysis(message);
  if (aiSections.length > 0) {
    blocks.push({ type: 'divider' });
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*🤖 AI Analysis:*'
      }
    });
    
    aiSections.forEach(section => {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: section
        }
      });
    });
  }
  
  // Model & Cost Info
  if (data.model || data.cost) {
    const infoFields = [];
    
    if (data.model) {
      infoFields.push({
        type: 'mrkdwn',
        text: `*🤖 Model:*\n${data.model}`
      });
    }
    
    if (data.cost) {
      infoFields.push({
        type: 'mrkdwn',
        text: `*💰 Cost:*\n$${data.cost.toFixed(4)}`
      });
    }
    
    if (infoFields.length > 0) {
      blocks.push({ type: 'divider' });
      blocks.push({
        type: 'section',
        fields: infoFields
      });
    }
  }
  
  return blocks;
}
function createErrorBlocks(data, message) {
  const blocks = [];
  
  // Error Summary
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*🚨 Error Details:*\n${message.split('\n')[0]}`
    }
  });
  
  // Error Details
  const errorLines = message.split('\n').slice(1).filter(line => line.trim());
  if (errorLines.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: errorLines.join('\n')
      }
    });
  }
  
  return blocks;
}
function createSuccessBlocks(data, message) {
  const blocks = [];
  
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*🎉 Success:*\n${message}`
    }
  });
  
  return blocks;
}
function createGeneralBlocks(data, message) {
  const blocks = [];
  
  // แบ่งข้อความเป็นส่วน ๆ
  const sections = message.split('\n\n');
  
  sections.forEach(section => {
    if (section.trim()) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: section.trim()
        }
      });
    }
  });
  
  return blocks;
}
function extractAIAnalysis(message) {
  const sections = [];
  
  // ดึง Sentiment
  const sentimentMatch = message.match(/📊 Sentiment\s*:\s*(.+)/);
  if (sentimentMatch) {
    sections.push(`*📊 Sentiment:* ${sentimentMatch[1].trim()}`);
  }
  
  // ดึง Risk
  const riskMatch = message.match(/⚠️\s*Risk\s*:\s*(.+)/);
  if (riskMatch) {
    sections.push(`*⚠️ Risk:* ${riskMatch[1].trim()}`);
  }
  
  // ดึง Timing
  const timingMatch = message.match(/⏰ Timing\s*:\s*(.+)/);
  if (timingMatch) {
    sections.push(`*⏰ Timing:* ${timingMatch[1].trim()}`);
  }
  
  return sections;
}
function activateAlertByAlertType(runId, symbol, alertType) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = rows[i][7];
    const currentSymbol = rows[i][2];
    const aAlertType = rows[i][8];
    const status = rows[i][6];

    if (
      String(currentRunId).trim() === String(runId).trim() &&
      String(currentSymbol).trim() === String(symbol).trim() &&
      aAlertType === alertType &&
      status === "Pending"
    ) {
      sheet.getRange(i + 1, 7).setValue("Active");
      sheet.getRange(i + 1, taproLifecycleColumns_(sheet).ActivatedAt + 1).setValue(new Date());
      Logger.log(`Activated AlertType: ${alertType} for ${symbol} with Run ID: ${runId}`);
    }
  }
}

function cancelAllAlerts(runId, symbol) {
  const sheet = getSheet(), rows = sheet.getDataRange().getValues();
  if(typeof taproCommandCancelRows_==='function')taproCommandCancelRows_(rows,runId,symbol,null,'USER_CANCELLED');
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][7]).trim() === String(runId).trim() &&
        String(rows[i][2]).trim() === String(symbol).trim() &&
        ['Active', 'Pending', 'Review'].includes(String(rows[i][6]).trim())) {
      sheet.getRange(i + 1, 7).setValue('Cancelled');
    }
  }
  cleanupTPMostCountersByRunId(runId);
  if(typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();
  // Shared project triggers must survive cancellation of an individual run/user.
}

function deleteAlert(alertId) {
  const startTime = new Date().getTime();
  try {
    const sheet = getSheet();
    const rows = sheet.getDataRange().getValues();
    let runIdToDelete = null;
    let username = null;

    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === alertId) {
        runIdToDelete = String(rows[i][7]).trim();
        username = rows[i][9];
        break;
      }
    }

    if (!runIdToDelete) {
      return { success: false, message: `ไม่พบ Alert ที่มี ID: ${alertId}` };
    }

    if(typeof taproCommandCancelRows_==='function')taproCommandCancelRows_(rows,runIdToDelete,null,username,'USER_DELETED_PLAN');

    taproRememberRemoval_(runIdToDelete,username);
    for (let i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][7]).trim() === runIdToDelete) {
        const alertIdRow = rows[i][0];
        const alertType = rows[i][8];
        const symbol = rows[i][2];
        const targetPrice = rows[i][3];
        const condition = rows[i][5];
        const message = `Alert ถูกลบ: ${alertIdRow}`;

        sheet.deleteRow(i + 1);
        Logger.log(`ลบ Alert ID: ${alertIdRow} เรียบร้อยแล้ว.`);

        if (username && typeof username === 'string' && username.trim() !== '') {
          logStat(username, rows[i][1], symbol, alertType, targetPrice, condition, "Cancelled", message);
        }
      }
    }

    taproRemoveSignalHistory_(runIdToDelete,username);
    cleanupTPMostCountersByRunId(runIdToDelete);

    const remainingActiveAlerts = getAlerts().some(alert => alert.status === "Active");
    if (!remainingActiveAlerts) {
      deleteAllCheckPriceTriggers();
    }

    if(typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();
    return { success: true, message: `ลบ Alert ทั้งหมดที่เกี่ยวข้องกับ Alert ID: ${alertId} เรียบร้อยแล้ว.` };
  } catch (error) {
    Logger.log(`Error in deleteAlert: ${error.message}`);
    return { success: false, message: `Error: ${error.message}` };
  } finally {
    const endTime = new Date().getTime();
    const durationSeconds = (endTime - startTime) / 1000;
    Logger.log(`deleteAlert ใช้เวลา: ${durationSeconds} วินาที`);

  }
}
function deleteMultipleAlerts(alertIds, username) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const runIdsToDelete = new Set();

  alertIds.forEach(alertId => {
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === alertId && rows[i][9] && rows[i][9].toLowerCase() === username.toLowerCase()) {
        runIdsToDelete.add(String(rows[i][7]).trim());
        break;
      }
    }
  });

  if (runIdsToDelete.size === 0) {
    return { success: false, message: 'ไม่พบ Alert ที่ต้องการลบ หรือ Alert ไม่ใช่ของคุณ.' };
  }

  if(typeof taproCommandCancelRows_==='function')runIdsToDelete.forEach(id=>taproCommandCancelRows_(rows,id,null,username,'USER_DELETED_PLAN'));
  runIdsToDelete.forEach(id=>taproRememberRemoval_(id,username));

  for (let i = rows.length - 1; i >= 1; i--) {
    if (runIdsToDelete.has(String(rows[i][7]).trim()) && rows[i][9] && rows[i][9].toLowerCase() === username.toLowerCase()) {
      const alertId = rows[i][0];
      const symbol = rows[i][2];
      const targetPrice = rows[i][3];
      const condition = rows[i][5];
      const message = `Alert ถูกลบ: ${alertId}`;
      sheet.deleteRow(i + 1);
      Logger.log(`ลบ Alert ID: ${alertId} เรียบร้อยแล้ว.`);

      if (username && typeof username === 'string' && username.trim() !== '') {
        logStat(username, rows[i][1], symbol, rows[i][8], targetPrice, condition, "Cancelled", message);
      }
    }
  }

  runIdsToDelete.forEach(runId => {taproRemoveSignalHistory_(runId,username);cleanupTPMostCountersByRunId(runId);});

  const remainingActiveAlerts = getAlerts().some(alert =>
    alert.status === "Active" &&
    alert.username &&
    String(alert.username).toLowerCase() === username.toLowerCase()
  );
  if (!remainingActiveAlerts) {
    deleteAllCheckPriceTriggers(username);
  }

  if(typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();
  return { success: true, message: `ลบออเดอร์ทั้งหมด ${runIdsToDelete.size} ออเดอร์ เรียบร้อยแล้ว.` };
}

function getTimezoneOffsetMsAt(utcMs, timezone) {
  const z = Utilities.formatDate(new Date(utcMs), timezone, "Z"); // เช่น -0400
  const sign = z[0] === "-" ? -1 : 1;
  const hh = Number(z.slice(1, 3));
  const mm = Number(z.slice(3, 5));

  if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
    return 0;
  }

  return sign * ((hh * 60 + mm) * 60 * 1000);
}

/**
 * FMP historical-chart intraday date ของ XAU/USD จาก log เป็นเวลา New York / Eastern Time
 * เช่น raw "2026-07-07 03:10:00" = 14:10 เวลาไทยช่วง EDT
 */
function parseFmpDateToTsSec(dateStr) {
  const s = String(dateStr || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(s);

  if (!m) {
    const fallback = new Date(s).getTime();
    return Number.isFinite(fallback) ? Math.floor(fallback / 1000) : null;
  }

  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const h = Number(m[4]);
  const mi = Number(m[5]);
  const sec = Number(m[6]);

  // สร้างเวลาแบบ naive ก่อน แล้วแปลงจาก America/New_York → UTC epoch
  const naiveUtcMs = Date.UTC(y, mo, d, h, mi, sec);

  let offsetMs = getTimezoneOffsetMsAt(naiveUtcMs, "America/New_York");
  let actualUtcMs = naiveUtcMs - offsetMs;

  // second pass เผื่อใกล้ช่วง DST switch
  const offsetMs2 = getTimezoneOffsetMsAt(actualUtcMs, "America/New_York");
  if (offsetMs2 !== offsetMs) {
    actualUtcMs = naiveUtcMs - offsetMs2;
  }

  return Math.floor(actualUtcMs / 1000);
}

function getForexData(symbol, timeframe) {
  if(typeof taproMt5Enabled_==='function' && taproMt5Enabled_(symbol))return taproMt5ForexData_(symbol,timeframe);
  return taproFmpForexData_(symbol,timeframe);
}

// Retained for non-XAU symbols and frozen legacy FMP plans only.
function taproFmpForexData_(symbol, timeframe) {
  if (!symbol || !timeframe) {
    console.error("❌ Symbol หรือ Timeframe ไม่ถูกต้อง");
    return null;
  }

  const fmpSymbol = symbol.replace("/", "");
  let actualTF = timeframe;
  let needAggregate = false;

  if (timeframe === "1w" || timeframe === "month") {
    actualTF = "1d";
    needAggregate = true;
  } else {
    actualTF = mapTimeframeForFMP(timeframe);
  }

  const limit = getFmpLimitForTimeframe(timeframe);
  const url =
    `https://financialmodelingprep.com/api/v3/historical-chart/${actualTF}/${fmpSymbol}?apikey=${FMP_CANDLE}&limit=${limit}`;

  try {
    const response = UrlFetchApp.fetch(url, {
      method: "get",
      muteHttpExceptions: true,
    });

    const data = JSON.parse(response.getContentText() || "[]");

    if (!Array.isArray(data) || data.length === 0) {
      console.error("❌ ไม่พบข้อมูล Candle จาก FMP หรือข้อมูลว่าง");
      return null;
    }

    let candles = data
      .map(item => {
        const dt = parseFmpDateToTsSec(item.date);

        return {
          o: parseFloat(item.open),
          h: parseFloat(item.high),
          l: parseFloat(item.low),
          c: parseFloat(item.close),
          t: dt,
          tm: item.date,
          pattern: "⚪ Neutral",
        };
      })
      .filter(c =>
        Number.isFinite(c.o) &&
        Number.isFinite(c.h) &&
        Number.isFinite(c.l) &&
        Number.isFinite(c.c) &&
        Number.isFinite(c.t)
      )
      .sort((a, b) => Number(b.t) - Number(a.t));

    if (!candles.length) {
      console.error("❌ Candle parsed แล้วว่าง หรือ timestamp ไม่ถูกต้อง");
      return null;
    }

    if (needAggregate) {
      candles = aggregateCandles(candles, timeframe);
    }

    const latestCandle = candles[0];

    return {
      timeframe,
      open: latestCandle.o,
      high: latestCandle.h,
      low: latestCandle.l,
      close: latestCandle.c,
      timestamp: latestCandle.t,
      candles: candles,
    };
  } catch (err) {
    console.error(`❌ Error fetching data for ${symbol} - ${timeframe}`, err);
    return null;
  }
}


function mapTimeframeForFMP(tf) {
  switch(tf) {
    case '1m':   return '1min';
    case '5m':   return '5min';
    case '15m':  return '15min';
    case '30m':  return '30min';
    case '1h':   return '1hour';
    case '4h':   return '4hour';
    case '1d':   return '1day';
    case '1w':   return '1week';
    case 'month':   return '1month';
    default:
      return '1day';
  }
}

// NEW — เลือก limit สำหรับ FMP ตาม TF ที่ขอ (ลดจาก 900 ลงอย่างปลอดภัย)
function getFmpLimitForTimeframe(tf) {
  const t = String(tf || '').toLowerCase();
  const table = {
    '1m': 500, '5m': 450, '15m': 400, '30m': 350,
    '1h': 300, '4h': 280, '1d': 240, '1w': 240, 'month': 240
  };
  return table[t] || 300; // fallback ปลอดภัย
}

// NEW — ดึงแท่งเทียนแบบมีแคชต่อ “รอบการรัน”
function getForexDataCached(symbol, timeframe) {
  const key = `${splitSymbol(symbol)}|${timeframe}`;
  const hit = RUN_CACHE.candles.get(key);
  if (hit) return hit;                // cache hit → คืนทันที

  const data = getForexData(symbol, timeframe); // ไปดึงจริง
  if (data && data.candles && data.candles.length) {
    RUN_CACHE.candles.set(key, data); // เก็บ cache เฉพาะกรณีข้อมูลสมบูรณ์
  }
  return data;
}

function aggregateCandles(dailyCandles, type) {
  const src=Array.isArray(dailyCandles)?dailyCandles:[];
  const results=[]; let current=null, keyNow=null;
  for (let i=0;i<src.length;i++) {
    const d=src[i], dt=new Date(Number(d.t)*1000); let key;
    if (type==='1w') key=`${dt.getUTCFullYear()}-W${getWeekNumber(dt)}`;
    else key=`${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}`;
    if (!current||key!==keyNow) {
      if (current) results.push(current);
      current={...d}; keyNow=key;
    } else {
      current.h=Math.max(Number(current.h),Number(d.h));
      current.l=Math.min(Number(current.l),Number(d.l));
      current.o=Number(d.o);
    }
  }
  if (current) results.push(current);
  return results;
}



function getWeekNumber(dateObj) {
  const d = new Date(dateObj.getTime());
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(),0,1);
  const dayNum = Math.floor((d - yearStart) / 86400000) + 1;
  return Math.ceil(dayNum / 7);
}

/************************************************************
 * Transform & Utility
 ************************************************************/
function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function transformMessage(message) {
  message = message.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const replacements = {
    "Take Profit": "แนวต้าน/แนวรับที่น่าสนใจ",
    "จุดเข้า": "จุดเริ่มต้นของการวางแผนการลงทุน",
    "จุดหยุดขาดทุน": "จุดควบคุมความเสี่ยงทางการเงิน",
    "จุดทำกำไร": "เป้าหมายผลตอบแทนทางการเงิน"
  };

  Object.keys(replacements).forEach(original => {
    const regex = new RegExp(escapeRegExp(original), 'g');
    message = message.replace(regex, replacements[original]);
  });

  const prohibitedWords = [
    "*","**","***","****"
  ];
  prohibitedWords.forEach(word => {
    const escapedWord = escapeRegExp(word);
    const regex = new RegExp(escapedWord, 'g');
    message = message.replace(regex, '');
  });

  return message;
}

function isValidSymbol(sym){
  const clean = sym.replace('/', '').toUpperCase();

  // ----- Override: ให้ผ่านเลยถ้าเป็น CLUSD -----
  if (CUSTOM_SYMBOLS.includes(clean)) return true;

  /* เงื่อนไขตรวจคู่เงินเดิมอยู่ต่อจากนี้ ไม่ต้องแก้ */
  const parts = sym.split('/');
  if (parts.length !== 2) return false;
  const [base, quote] = parts;
  return base.length === 3 && QUOTE_CURRENCIES.includes(quote);
}

function splitSymbol(symbol) {
  let upperSymbol = symbol.toUpperCase();
  if (upperSymbol.endsWith('USDT')) {
    upperSymbol = upperSymbol.slice(0, -4) + 'USD';
  }
  if (upperSymbol.includes('/')) {
    return upperSymbol.replace('/', '');
  }
  for (let quote of QUOTE_CURRENCIES) {
    if (upperSymbol.endsWith(quote)) {
      const base = upperSymbol.slice(0, -quote.length);
      return `${base}${quote}`;
    }
  }
  return upperSymbol;
}

function formatSymbol(inputSymbol) {
  return splitSymbol(inputSymbol);
}

/* ---------- ปรับรูปแบบเลขทศนิยม ---------- */
function formatDecimal(symbol, value) {
  /* คู่ที่ต้องกำหนดจุดทศนิยมตายตัว */
  const DECIMAL_MAP = {
    'XAUUSD': 2, 'XAU/USD': 2,
    'XAGUSD': 3, 'CLUSD': 3,
    'BTCUSD': 2, 'ETHUSD': 2
  };

  const cleanSym = symbol.toUpperCase().replace('/','');
  let decimalPlaces = DECIMAL_MAP[symbol] ?? DECIMAL_MAP[cleanSym];

  /* ถ้าไม่อยู่ในตาราง ให้เลือกตามลักษณะราคา */
  if (decimalPlaces === undefined) {
    if (symbol.includes('JPY'))        decimalPlaces = 3;     // xxx/JPY
    else if (value < 1)                decimalPlaces = 8;
    else if (value < 10)               decimalPlaces = 5;
    else if (value < 100)              decimalPlaces = 3;
    else                               decimalPlaces = 2;
  }
  return Number(value).toFixed(decimalPlaces);
}

/************************************************************
 * 1)  calculateRSI  (Adaptive period + Divergence)
 ************************************************************/
function calculateRSI(candles, basePeriod = 14, lookback = 200, atrValue = null) {
  if (!Array.isArray(candles) || candles.length < Math.max(16,basePeriod+2)) return {currentRSI:null,rsiHistory:[],signal:'Neutral',strength:0,bullishDiv:false,bearishDiv:false};
  let period=basePeriod;
  const latest=Number(candles[0]?.c);
  if (Number.isFinite(atrValue)&&atrValue>0&&latest>0) {
    const factor=1+Math.max(0,Math.min(0.25,(Number(atrValue)/latest)*10));
    period=Math.max(7,Math.min(28,Math.round(basePeriod/factor)));
  }
  const src=candles.slice(0,Math.min(candles.length,period+lookback+60)).map(k=>Number(k.c)).filter(Number.isFinite).reverse();
  if (src.length<period+2) return {currentRSI:null,rsiHistory:[],signal:'Neutral',strength:0,bullishDiv:false,bearishDiv:false};
  let gain=0,loss=0; for(let i=1;i<=period;i++){const d=src[i]-src[i-1];if(d>0)gain+=d;else loss-=d;}
  let ag=gain/period,al=loss/period; const histOld=[];
  const calc=()=>ag===0&&al===0?50:al===0?100:100-(100/(1+ag/al));
  histOld.push(calc());
  for(let i=period+1;i<src.length;i++){const d=src[i]-src[i-1],g=d>0?d:0,l=d<0?-d:0;ag=((ag*(period-1))+g)/period;al=((al*(period-1))+l)/period;histOld.push(calc());}
  const rsiHistory=histOld.slice(-Math.min(histOld.length,lookback)).reverse().map(x=>+x.toFixed(2));
  const currentRSI=rsiHistory[0];
  let pct=.5; try{const p=atrPercentile(candles);if(Number.isFinite(p))pct=Math.max(0,Math.min(1,p));}catch(e){}
  let OB=70,OS=30;if(pct>.8){OB=80;OS=20;}else if(pct<.2){OB=72;OS=28;}
  let signal='Neutral',strength=50;if(currentRSI>=OB){signal='Overbought';strength=75;}else if(currentRSI<=OS){signal='Oversold';strength=75;}
  let bullishDiv=false,bearishDiv=false; const w=pct>.8?4:pct<.2?7:6;
  if(rsiHistory.length>w&&candles.length>w){const rs=rsiHistory[0]-rsiHistory[w],ps=Number(candles[0].c)-Number(candles[w].c);bullishDiv=rs>0&&ps<0;bearishDiv=rs<0&&ps>0;if(bullishDiv){signal+=' + BullDiv';strength=Math.min(100,strength+10);}if(bearishDiv){signal+=' + BearDiv';strength=Math.min(100,strength+10);}}
  return {currentRSI,rsiHistory,signal,strength,bullishDiv,bearishDiv};
}


/************************************************************
 * 2)  calculateStochastic (period ผูก tradeType + cross-signal)
 ************************************************************/
function calculateStochastic(
  candles,
  tradeType = 'daytrade',
  overSoldLevel = 20,
  overBoughtLevel = 80,
  lookback = 500
) {
  const cfg = (tradeType === 'swingtrade') ? { K: 9, D: 3, S: 3 } : { K: 14, D: 5, S: 5 };
  if (!candles || candles.length < (cfg.K + cfg.D + cfg.S)) {
    return { stochK: null, stochD: null, stochKHistory: [], stochDHistory: [], signal: 'Neutral' };
  }

  // ทำให้เรียงเวลา: เก่าสุด -> ใหม่สุด
  const arr = candles.slice().reverse();

  // helper: SMA
  const SMA = (series, n) => {
    const out = [];
    let sum = 0;
    for (let i = 0; i < series.length; i++) {
      sum += series[i];
      if (i >= n) sum -= series[i - n];
      if (i >= n - 1) out.push(+((sum / n).toFixed(2)));
    }
    return out;
  };

  // %K raw  (Fast K)
  const kRaw = [];
  for (let i = cfg.K - 1; i < arr.length; i++) {
    const window = arr.slice(i - cfg.K + 1, i + 1); // หน้าต่าง K แท่ง ล่าสุดคือ arr[i]
    const low = Math.min(...window.map(c => c.l));
    const high = Math.max(...window.map(c => c.h));
    const denom = (high - low);

    let k;
    if (denom === 0) {
      // ราคาแบน: ใช้ค่าก่อนหน้า ถ้าไม่มีให้ 50
      k = (kRaw.length ? kRaw[kRaw.length - 1] : 50);
    } else {
      k = ((arr[i].c - low) / denom) * 100;
    }
    kRaw.push(+k.toFixed(2));
  }

  // Slow %D แบบสองชั้น (ตามโค้ดเดิมของคุณ: SMA(K, D) แล้ว SMA(..., S))
  const tempD = SMA(kRaw, cfg.D);
  const dSlow = SMA(tempD, cfg.S);

  // เลือกค่าล่าสุด
  const stochK = kRaw.length ? kRaw[kRaw.length - 1] : null;
  const stochD = dSlow.length ? dSlow[dSlow.length - 1] : null;

  // สร้าง history (latest-first เพื่อให้สอดคล้องกับ RSI ของคุณ)
  const kHist = kRaw.slice(-lookback).reverse();
  const dHist = dSlow.slice(-lookback).reverse();

  // สัญญาณพื้นฐาน
  let signal = 'Neutral';
  if (stochK != null && stochD != null) {
    const prevK = kRaw.length >= 2 ? kRaw[kRaw.length - 2] : stochK;
    const prevD = dSlow.length >= 2 ? dSlow[dSlow.length - 2] : stochD;

    const crossedUp   = prevK <= prevD && stochK > stochD;
    const crossedDown = prevK >= prevD && stochK < stochD;

    if (stochK >= overBoughtLevel && stochD >= overBoughtLevel) signal = 'Overbought';
    if (stochK <= overSoldLevel   && stochD <= overSoldLevel)   signal = 'Oversold';

    // cross ที่มีบริบท (ลดสัญญาณหลอก)
    if (crossedUp && stochK <= (overSoldLevel + 10))  signal = 'BullCross';
    if (crossedDown && stochK >= (overBoughtLevel - 10)) signal = 'BearCross';
  }

  return {
    stochK, stochD,
    stochKHistory: kHist,
    stochDHistory: dHist,
    signal
  };
}

function calculateIndicators(candles,
                             tradeType = 'daytrade',
                             atrValue  = null) {

  const rsiRes   = calculateRSI(candles, 14, 300, atrValue);
  const stochRes = calculateStochastic(candles, tradeType);
  const macdRes  = calculateMACD(candles);

  return {
    rsi:         rsiRes.currentRSI,
    rsiSignal:   rsiRes.signal,

    stochK:      stochRes.stochK,
    stochD:      stochRes.stochD,
    stochSignal: stochRes.signal,

    macdSignal:  macdRes ? macdRes.signal : 'Neutral',

    bullishDiv:  rsiRes.bullishDiv,
    bearishDiv:  rsiRes.bearishDiv
  };
}


/************************************************************
 * Get / Manage Alerts
 ************************************************************/
function getAlerts() {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const stateColumn=(rows[0]||[]).indexOf('Lifecycle JSON'),reasonColumn=(rows[0]||[]).indexOf('Status Reason');
  
  const alerts = rows.slice(1)
    .filter(row => row[0])
    .map(row => {
      let lifecycle=null;
      try {
        const state=JSON.parse(stateColumn>=0 ? row[stateColumn]||'null' : 'null');
        if(state)lifecycle={phase:state.phase,entryKnown:state.entryKnown,cursorTs:state.cursorTs,dataIssue:state.dataIssue,recovery:state.recovery,planReview:state.plan?.planReview||null};
      } catch(error) {}
      return {
      id: row[0],
      type: row[1],
      symbol: row[2],
      price: row[3],
      message: row[4],
      condition: row[5],
      status: row[6],
      runId: String(row[7]).trim(),
      alertType: row[8],
      username: row[9],
      createdAt: row[10] || null,
      statusReason:reasonColumn>=0 ? row[reasonColumn]||'' : '',
      lifecycle
    };});
  
  return alerts;
}

function manageTriggers(action, username) {
  const startTime = new Date().getTime();
  try {
    if (action === 'deleteAll') {
      return deleteAllCheckPriceTriggers(username);
    } else if (action === 'getAll') {
      const triggers = getTriggersForUser(username);
      return { success: true, triggers: triggers };
    } else {
      return { success: false, message: '⚠️ ไม่รู้จัก Action ที่ร้องขอ.' };
    }
  } catch (error) {
    Logger.log(`Error in manageTriggers: ${error.message}`);
    return { success: false, message: `เกิดข้อผิดพลาด: ${error.message}` };
  } finally {
    const endTime = new Date().getTime();
    const durationSeconds = (endTime - startTime) / 1000;
    Logger.log(`manageTriggers ใช้เวลา: ${durationSeconds} วินาที`);

  }
}

function deleteAllCheckPriceTriggers(username) {
  try {
    Logger.log(`Attempting to delete alerts for username: ${username}`);
    const sheet = getSheet();
    const rows  = sheet.getDataRange().getValues();

    let deletedCount = 0;
    const targetUser = String(username || '').trim().toLowerCase();
    if(typeof taproCommandCancelRows_==='function'){
      const ids=new Set(rows.slice(1).filter(r=>String(r[9]||'').trim().toLowerCase()===targetUser).map(r=>String(r[7]||'')).filter(Boolean));
      ids.forEach(id=>taproCommandCancelRows_(rows,id,null,username,'USER_CLEARED_PLANS'));
    }

    // ✅ ลบจาก "แถวจริงในชีท" ไล่จากล่างขึ้นบน เพื่อไม่ให้ index ขยับ
    for (let r = rows.length - 1; r >= 1; r--) { // r=0 คือ header
      const rowUser = String(rows[r][9] || '').trim().toLowerCase(); // คอลัมน์ Username
      if (rowUser && rowUser === targetUser) {
        const alertId = rows[r][0]; // เก็บไว้ log ก่อนลบ
        sheet.deleteRow(r + 1);     // แถวในชีทเริ่มที่ 1
        deletedCount++;
        Logger.log(`Deleted Alert ID: ${alertId} for Username: ${username}`);
      }
    }

    const remainingActiveAlerts = getAlerts().some(alert => alert.status === "Active");
    Logger.log(`Remaining Active Alerts: ${remainingActiveAlerts}`);
    if(typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();

    if (!remainingActiveAlerts) {
      const triggers = ScriptApp.getProjectTriggers();
      let triggersDeleted = 0;
      triggers.forEach(trigger => {
        const fn = trigger.getHandlerFunction();
        if (fn === 'checkAllAlerts' || fn === 'autoAnalyzeSymbols') {
          ScriptApp.deleteTrigger(trigger);
          Logger.log(`Deleted Trigger for ${fn}`);
          triggersDeleted++;
        }
      });
      Logger.log(`Total Triggers Deleted: ${triggersDeleted}`);
      return { success: true, message: `ลบ Alert ทั้งหมด ${deletedCount} ตัวและลบ Trigger ทั้งหมด ${triggersDeleted} ตัวเรียบร้อยแล้ว.` };
    } else {
      Logger.log(`There are still active alerts remaining.`);
      return { success: true, message: `ลบ Alert ทั้งหมด ${deletedCount} ตัวแล้ว แต่ยังมี Active Alerts อยู่ในระบบ Trigger จะยังคงทำงาน.` };
    }
  } catch (error) {
    Logger.log(`Error deleting alerts and triggers: ${error.message}`);
    console.error("Error deleting alerts and triggers: " + error.message);
    return { success: false, message: '⚠️ เกิดข้อผิดพลาดในการลบ Alert และ Trigger.' };
  }
}

function getTriggersForUser(username) {
  const alerts = getAlerts();
  const userAlerts = alerts.filter(alert =>
    alert.username &&
    alert.username.toLowerCase() === username.toLowerCase() &&
    ['Active', 'Review'].includes(alert.status)
  );
  const triggers = userAlerts.map(alert => ({
    alertId: alert.id,
    type: alert.type,
    symbol: alert.symbol,
    targetPrice: alert.price,
    condition: alert.condition,
    status: alert.status,
    runId: alert.runId,
    alertType: alert.alertType
  }));
  return triggers;
}

/************************************************************
 * 1)  Logger Helper  (วางไว้เหนือสุดของไฟล์หรือใต้ CONST ก็ได้)
 ************************************************************/
const _logBuffer = [];                                // เก็บข้อความชั่วคราวระหว่างรอบ

function L(msg) {                                     // ใช้แทน Logger.log
  const ts = Utilities.formatDate(
      new Date(), 'Asia/Bangkok', 'HH:mm:ss');
  Logger.log(msg);                                    // ยังคงลง Execution log
  _logBuffer.push(`[${ts}] ${msg}`);
}

function flushLogBuffer() {                           // เรียกใน finally
  if (_logBuffer.length === 0) return;
  const sheet = getDebugLogSheet();
  const today = Utilities.formatDate(
      new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  _logBuffer.forEach(txt => sheet.appendRow([today, txt]));
  _logBuffer.length = 0;                              // ล้างบัฟเฟอร์
}

function getDebugLogSheet() {
  const ss   = SpreadsheetApp.openById(SHEET_ID);
  const name = 'DebugLog';
  let sh     = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(['Date', 'Log']);                    // header
    sh.setFrozenRows(1);
  }
  return sh;
}

/**
 * _pickLocalSwing – หา swing high/low ใกล้ราคาปัจจุบันจากชุดแท่ง (index 0 = ล่าสุด)
 * direction: 'buy' -> หาสวิงโลต่ำกว่าราคา | 'sell' -> หาสวิงไฮสูงกว่าราคา
 */
function _pickLocalSwing(candles, spot, direction, windowW = 3, scan = 150) {
  if (!candles || candles.length < windowW * 2 + 2) return null;
  const W = Math.max(2, windowW);
  const MAX = Math.min(scan, candles.length - W - 1);

  let candidates = [];
  for (let i = W; i < MAX; i++) {
    const slice = candles.slice(i - W, i + W + 1);
    const c = candles[i];
    const isHigh = slice.every(k => c.h >= k.h);
    const isLow  = slice.every(k => c.l <= k.l);

    if (direction === 'buy'  && isLow  && c.l < spot) candidates.push({price:c.l, i});
    if (direction === 'sell' && isHigh && c.h > spot) candidates.push({price:c.h, i});
  }
  if (!candidates.length) return null;

  candidates.sort((a,b) => Math.abs(a.price - spot) - Math.abs(b.price - spot));
  return candidates[0];
}

function buildTrendAlignedLevels(symbol, wanted, structuralData, confirmationData, entryData, tradeType, atrInput) {
  // Deprecated forced-repricing helper. Structural candidate book is authoritative.
  return null;
}

/************************************************************
 * REPLACE: enforceWithTrendOrReject(...)
 * ระบบ Entry/SL/TP1 ไม่ควรเก็บไม้สวนเทรนด์แรง
 ************************************************************/
function enforceWithTrendOrReject(
  alerts,
  primaryTrend,
  symbol,
  structuralData,
  confirmationData,
  entryData,
  tradeType,
  atr,
  usedModel,
  setupModeRequested = null
) {
  try {
    const entry = alerts.find(a => a.alertType === 'Entry');

    if (!entry) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: 'no-entry'
      };
    }

    const trend = String(primaryTrend?.trend || 'Neutral');
    const strength = Number(primaryTrend?.strength || 0);

    if (taproAnalysisRules_(symbol).isXAU) {
      const ctx = taproInstitutionalContext_(symbol, structuralData, confirmationData,
        entryData, atr, Number(getSymbolSpread(symbol) || 0), getCurrentPrice(symbol));
      const direction = taproDirectionDecision_(entry.type, primaryTrend, ctx, symbol, setupModeRequested);
      return { alerts, changed: false, rejected: !direction.ok,
        note: direction.ok ? 'xau-setup-policy-allow-to-qc' : direction.reasons.join('|') };
    }

    if (!['Bullish', 'Bearish'].includes(trend) ||
        strength < PRIMARY_TREND_MODERATE) {
      return {
        alerts,
        changed: false,
        rejected: false,
        note: 'trend-not-strong'
      };
    }

    const isAgainst = isCounterTrendType(entry.type, primaryTrend);

    if (!isAgainst) {
      return {
        alerts,
        changed: false,
        rejected: false,
        note: 'already-aligned'
      };
    }

    if (strength >= PRIMARY_TREND_STRONG) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: `strong-counter-trend-rejected-${trend.toLowerCase()}`
      };
    }

    const reprompt = buildTrendAlignedReprompt(
      symbol,
      structuralData,
      confirmationData,
      entryData,
      tradeType,
      atr,
      trend
    );

    const llm = callaiAPI(usedModel || DEFAULT_AI_MODEL, reprompt, 0.15, 0.80);

    if (!llm?.content) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: 'reprompt-failed-reject-countertrend'
      };
    }

    const clean = transformMessage(llm.content);

    const originalRunId = String(
      entry.runId ||
      alerts?.[0]?.runId ||
      `RUN-${Date.now()}-ENF`
    );

    const parsed = parseAlertsFromMessage(
      clean,
      symbol,
      tradeType,
      originalRunId,
      structuralData,
      confirmationData,
      atr
    );

    if (!parsed || !parsed.length) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: 'parse-failed-reject-countertrend'
      };
    }

    parsed.forEach(a => {
      a.runId = originalRunId;
    });

    const entryNew = parsed.find(a => a.alertType === 'Entry');
    const slNew    = parsed.find(a => a.alertType === 'SL');
    const tp1New   = parsed.find(a => a.alertType === 'TP1');

    if (!entryNew || !slNew || !tp1New) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: 'missing-core-after-reprompt'
      };
    }

    const buyNew  = /buy/i.test(entryNew.type);
    const sellNew = /sell/i.test(entryNew.type);

    if ((trend === 'Bullish' && !buyNew) ||
        (trend === 'Bearish' && !sellNew)) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: 'llm-not-aligned-after-reprompt'
      };
    }

    const gate = softGateCoreSetup(
      parsed,
      symbol,
      entryData,
      atr,
      tradeType
    );

    if (!gate.ok) {
      return {
        alerts,
        changed: false,
        rejected: true,
        note: `realigned-setup-failed-gate: ${gate.reasons.join(' | ')}`
      };
    }

    return {
      alerts: parsed,
      changed: true,
      rejected: false,
      note: 'realigned-by-llm-primary-tp1'
    };

  } catch (e) {
    Logger.log('enforceWithTrendOrReject error: ' + e.message);

    return {
      alerts,
      changed: false,
      rejected: true,
      note: 'error-reject-for-safety'
    };
  }
}

/************************************************************
 * NEW HELPER: getTimeframeSeconds(tf)
 * แปลง timeframe เป็นวินาที ใช้เช็คแท่งปิด/ความสด
 ************************************************************/
function getTimeframeSeconds(tf) {
  const key = String(tf || '').toLowerCase().trim();

  const map = {
    '1m': 60,
    '5m': 5 * 60,
    '15m': 15 * 60,
    '30m': 30 * 60,
    '1h': 60 * 60,
    '4h': 4 * 60 * 60,
    '1d': 24 * 60 * 60,
    '1w': 7 * 24 * 60 * 60,
    'month': 30 * 24 * 60 * 60,
    '1mo': 30 * 24 * 60 * 60
  };

  return map[key] || 60 * 60;
}

/************************************************************
 * NEW HELPER: dropFormingCandle(data)
 * ตัด "แท่งที่ยังไม่ปิด" ออกจากชุดข้อมูล (index 0 = ล่าสุด)
 * ใช้เฉพาะเส้นทางวิเคราะห์ (analysis path) เท่านั้น
 * ห้ามนำไปใช้กับ trigger probe / checkAllAlerts
 ************************************************************/
function dropFormingCandle(data) {
  try {
    if (!data || !Array.isArray(data.candles) || data.candles.length < 2) {
      return data;
    }

    const tfSec = getTimeframeSeconds(data.timeframe);
    const nowSec = Math.floor(Date.now() / 1000);

    function toSec(rawTs) {
      if (typeof normalizeTsSec === 'function') {
        const v = normalizeTsSec(rawTs);
        return Number.isFinite(Number(v)) ? Number(v) : NaN;
      }

      const n = Number(rawTs);
      if (!Number.isFinite(n)) return NaN;

      // timestamp milliseconds
      if (n > 1e12) return Math.floor(n / 1000);

      // timestamp seconds
      return n;
    }

    let candles = data.candles;
    let dropped = 0;

    /************************************************************
     * ตัดแท่งที่ยังไม่ปิด
     * - ปกติจะตัดแค่ 1 แท่ง
     * - เผื่อ provider ส่งแท่งอนาคต/ผิด session มา 2 แท่ง
     ************************************************************/
    while (candles.length > 1 && dropped < 2) {
      const t = toSec(candles[0] && candles[0].t);

      if (!Number.isFinite(t)) {
        break;
      }

      const ageFromOpenSec = nowSec - t;

      if (ageFromOpenSec < tfSec) {
        candles = candles.slice(1);
        dropped++;
      } else {
        break;
      }
    }

    if (dropped === 0) {
      return data;
    }

    /************************************************************
     * Normalize timestamp ใน candles ที่เหลือให้เป็น seconds
     ************************************************************/
    const normalizedCandles = candles
      .map(c => {
        const ts = toSec(c && c.t);

        if (!Number.isFinite(ts)) {
          return null;
        }

        return Object.assign({}, c, {
          t: ts
        });
      })
      .filter(Boolean);

    if (!normalizedCandles.length) {
      return data;
    }

    const c0 = normalizedCandles[0];

    /************************************************************
     * สำคัญ:
     * ใช้ Object.assign เพื่อเก็บ field เดิมทั้งหมด เช่น
     * symbol, fetchedAt, spread, source, meta ฯลฯ
     ************************************************************/
    return Object.assign({}, data, {
      open: c0.o,
      high: c0.h,
      low: c0.l,
      close: c0.c,
      timestamp: c0.t,
      candles: normalizedCandles,
      droppedFormingCandles: dropped
    });

  } catch (e) {
    Logger.log('dropFormingCandle error: ' + (e.message || e));
    return data;
  }
}

/************************************************************
 * NEW HELPER: getAnalysisDataCached(symbol, timeframe)
 * เหมือน getForexDataCached แต่คืนเฉพาะ "แท่งที่ปิดแล้ว"
 * สำหรับใช้ในการวิเคราะห์/คำนวณ indicator เท่านั้น
 ************************************************************/
function getAnalysisDataCached(symbol, timeframe) {
  const data = getForexDataCached(symbol, timeframe);
  if (!data) return null;
  return dropFormingCandle(data);
}

/************************************************************
 * NEW HELPER: checkAnalysisFreshness(dataSets, maxLagBars)
 * เช็คว่าแท่งปิดล่าสุดของแต่ละ TF ยัง "สด" พอสำหรับวิเคราะห์
 * XAU/USD ต้องมีแท่งปิด M5 และ M15 ล่าสุด ใช้ maxLagBars กับกรอบอื่น
 * หมายเหตุ: ช่วงเปิดตลาดวันจันทร์เช้า อาจ stale ชั่วคราว 1-2 รอบ
 ************************************************************/
function checkAnalysisFreshness(dataSets, maxLagBars, symbol = '') {
  const lag = Number(maxLagBars) > 0 ? Number(maxLagBars) : 3;
  const nowSec = Math.floor(Date.now() / 1000);
  const required = taproIsXauUsd_(symbol) ? ['5m','15m'] : [];
  const reasons = [];

  for (const tf of required) {
    if (!(dataSets || []).some(d=>d?.timeframe===tf)) reasons.push(tf+' MISSING_CANDLES');
  }
  (dataSets || []).forEach(d => {
    if (!d || !Array.isArray(d.candles) || !d.candles.length) {
      reasons.push(`${d?.timeframe || 'unknown'}: MISSING_CANDLES`); return;
    }

    const tfSec = getTimeframeSeconds(d.timeframe);

    const rawTs = d.candles[0]?.t;
    const lastT = (typeof normalizeTsSec === 'function')
      ? normalizeTsSec(rawTs)
      : (Number(rawTs) > 1e12 ? Math.floor(Number(rawTs) / 1000) : Number(rawTs));

    if (!Number.isFinite(lastT) || lastT <= 0) {
      reasons.push(`${d.timeframe}: timestamp ไม่ถูกต้อง raw=${rawTs}`);
      return;
    }

    const ageSinceCloseSec = nowSec - (lastT + tfSec);
    if (ageSinceCloseSec < 0) {
      reasons.push(`${d.timeframe}: CANDLE_NOT_CLOSED_OR_FUTURE_TIMESTAMP`); return;
    }

    // MT5 timestamps are UTC opens. Each interval closes at its own boundary.
    if (required.includes(d.timeframe)) {
      const expectedClose = Math.floor(nowSec / tfSec) * tfSec;
      const actualClose = lastT + tfSec;
      if (actualClose !== expectedClose) {
        reasons.push(d.timeframe+' CLOSED_BAR_MISMATCH expectedCloseUtc='+new Date(expectedClose*1000).toISOString()+
          ' actualCloseUtc='+new Date(actualClose*1000).toISOString());
      }
      return;
    }
    if (ageSinceCloseSec > tfSec * lag) {
      const candleTimeTH = new Date(lastT * 1000).toLocaleString('th-TH', {
        timeZone: 'Asia/Bangkok'
      });

      reasons.push(
        `${d.timeframe}: แท่งปิดล่าสุดดูเหมือนเก่า ${Math.round(ageSinceCloseSec / 60)} นาที ` +
        `(candleTH=${candleTimeTH}, rawTs=${rawTs})`
      );
    }
  });

  if (reasons.length) {
    const msg = `⏸️ Freshness rejected: ${reasons.join(' | ')}`;
    Logger.log(msg);
    try { L(msg); } catch (e) {}
  }

  if (!dataSets?.length) reasons.push('MISSING_CANDLE_DATASETS');
  return {ok:reasons.length===0, warnOnly:false, reasons:[...new Set(reasons)]};
}

function debugParsedFmpTime() {
  const symbol = "XAU/USD";
  const timeframes = ["5m", "15m", "1h"];

  timeframes.forEach(tf => {
    const data = getForexData(symbol, tf);

    if (!data || !data.candles || !data.candles.length) {
      Logger.log(`❌ ${symbol} ${tf}: no parsed candles`);
      return;
    }

    const c = data.candles[0];
    const ageMin = Math.round((Date.now() / 1000 - c.t) / 60);

    Logger.log(
      `✅ ${symbol} ${tf} | raw=${c.tm} | ` +
      `parsedTH=${new Date(c.t * 1000).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} | ` +
      `age=${ageMin} min | O=${c.o} H=${c.h} L=${c.l} C=${c.c}`
    );
  });
}

function debugFmpRawDates() {
  const symbol = 'XAU/USD';
  const timeframes = ['5m', '15m', '1h'];

  timeframes.forEach(tf => {
    const fmpSymbol = symbol.replace('/', '');
    const actualTF = mapTimeframeForFMP(tf);
    const limit = 5;
    const url =
      `https://financialmodelingprep.com/api/v3/historical-chart/${actualTF}/${fmpSymbol}?apikey=${FMP_CANDLE}&limit=${limit}`;

    try {
      const response = UrlFetchApp.fetch(url, {
        method: 'get',
        muteHttpExceptions: true
      });

      const data = JSON.parse(response.getContentText() || '[]');

      Logger.log(`===== ${symbol} ${tf} raw FMP =====`);

      data.slice(0, 5).forEach((item, index) => {
        const parsedLocal = new Date(item.date);
        const parsedUtc = new Date(String(item.date).replace(' ', 'T') + 'Z');

        Logger.log(
          `#${index} raw=${item.date} | ` +
          `localTH=${parsedLocal.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })} | ` +
          `utcTH=${parsedUtc.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })} | ` +
          `O=${item.open} H=${item.high} L=${item.low} C=${item.close}`
        );
      });
    } catch (e) {
      Logger.log(`debugFmpRawDates error ${tf}: ${e.message}`);
    }
  });
}

/*
 * TAPRO SIGNAL LOG — FULL FUNCTIONS TO ADD / REPLACE
 * Generated from the live Code.gs inspected read-only.
 * This file does not contain API keys, tokens, webhooks, or credentials.
 *
 * INSTALL ORDER
 * 1) Add the constants and helper functions below once.
 * 2) Replace checkAndCancelStaleOrders() with the full version below.
 * 3) Replace checkAllAlerts() with the full version below.
 * 4) Replace processAnalysisWithDetailedLog() with the full version below.
 * 5) Run getSignalLogSheet() once to create TAProSignalLog.
 */

/**
 * TAPRO Signal Log (observer only)
 * - แยกจาก TAProAlerts เดิม
 * - ไม่แก้ Entry / SL / TP / RR / QC
 * - ทุกฟังก์ชันบันทึก fail-safe: ล้มเหลวแล้วคืน false ไม่ throw เข้าระบบหลัก
 */
const TAPRO_SIGNAL_LOG_SHEET = 'TAProSignalLog';
const TAPRO_SIGNAL_CODE_VERSION = 'LIFECYCLE-20260924-v2';

const TAPRO_SIGNAL_LOG_HEADERS = [
  'Run ID',
  'Username',
  'CreatedAt',
  'Symbol',
  'Trade Type',
  'Model',
  'Code Version',
  'Entry',
  'SL',
  'TP1',
  'TPMost',
  'Risk Distance',
  'Reward Distance',
  'Planned RR',
  'ATR',
  'ATR Multiple',
  'Spread',
  'Current Price',
  'Trend',
  'Trend Strength',
  'Pullback Ready',
  'QC Score',
  'QC Threshold',
  'QC Version',
  'QC Reasons',
  'QC Notes',
  'QC Trend Score',
  'QC ATR Score',
  'QC TP1 Score',
  'QC Entry Score',
  'QC Sanity Score',
  'QC Breakdown JSON',
  'Bangkok Hour',
  'Weekday',
  'Entry Status',
  'Exit Status',
  'Outcome',
  'Realized R',
  'Entry TriggeredAt',
  'Exit TriggeredAt',
  'Trigger Source',
  'UpdatedAt',
  'Entry Assessment',
  'SL Assessment',
  'TP Assessment',
  'Plan Review JSON',
  'Chart Entry Status',
  'Chart Exit Status',
  'Chart Outcome',
  'Chart Realized R',
  'Broker Cancel Reason'
];

function getSignalLogSheet() {
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName(TAPRO_SIGNAL_LOG_SHEET);
  let schemaChanged = false;

  if (!sheet) {
    sheet = spreadsheet.insertSheet(TAPRO_SIGNAL_LOG_SHEET);
    if (sheet.getMaxColumns() < TAPRO_SIGNAL_LOG_HEADERS.length)
      sheet.insertColumnsAfter(sheet.getMaxColumns(), TAPRO_SIGNAL_LOG_HEADERS.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, TAPRO_SIGNAL_LOG_HEADERS.length)
      .setValues([TAPRO_SIGNAL_LOG_HEADERS]);
    schemaChanged = true;
  } else {
    const lastColumn = sheet.getLastColumn();
    const currentHeaders = lastColumn > 0
      ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String)
      : [];

    if (currentHeaders.length === 0) {
      if (sheet.getMaxColumns() < TAPRO_SIGNAL_LOG_HEADERS.length)
        sheet.insertColumnsAfter(sheet.getMaxColumns(), TAPRO_SIGNAL_LOG_HEADERS.length - sheet.getMaxColumns());
      sheet.getRange(1, 1, 1, TAPRO_SIGNAL_LOG_HEADERS.length)
        .setValues([TAPRO_SIGNAL_LOG_HEADERS]);
      schemaChanged = true;
    } else {
      const missingHeaders = TAPRO_SIGNAL_LOG_HEADERS.filter(function(header) {
        return currentHeaders.indexOf(header) === -1;
      });

      if (missingHeaders.length > 0) {
        if(typeof sheet.getMaxColumns==='function'&&currentHeaders.length+missingHeaders.length>sheet.getMaxColumns())
          sheet.insertColumnsAfter(sheet.getMaxColumns(),currentHeaders.length+missingHeaders.length-sheet.getMaxColumns());
        sheet.getRange(1, currentHeaders.length + 1, 1, missingHeaders.length)
          .setValues([missingHeaders]);
        schemaChanged = true;
      }
    }
  }

  if (schemaChanged) {
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .setFontWeight('bold')
      .setBackground('#14213d')
      .setFontColor('#ffffff');
    sheet.autoResizeColumns(1, sheet.getLastColumn());
  }

  return sheet;
}

function taproSignalHeaderMap_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(value) { return String(value).trim(); });

  const map = {};
  headers.forEach(function(header, index) {
    if (header) map[header] = index;
  });

  return { headers: headers, map: map };
}

function taproSignalPut_(row, map, header, value) {
  if (Object.prototype.hasOwnProperty.call(map, header)) {
    row[map[header]] = value;
  }
}

function taproSignalGet_(row, map, header) {
  return Object.prototype.hasOwnProperty.call(map, header)
    ? row[map[header]]
    : '';
}

function taproSignalNumber_(value) {
  if (value === null || value === undefined || value === '') return '';
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : '';
}

function taproSignalText_(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(' | ');
  return value === null || value === undefined ? '' : String(value);
}

function taproSignalJson_(value) {
  try {
    return value ? JSON.stringify(value) : '';
  } catch (error) {
    return '';
  }
}

function taproFindSignalRow_(sheet, runId) {
  if (!runId || sheet.getLastRow() < 2) return 0;

  const schema = taproSignalHeaderMap_(sheet);
  const runIdIndex = schema.map['Run ID'];
  if (runIdIndex === undefined) return 0;

  const range = sheet.getRange(2, runIdIndex + 1, sheet.getLastRow() - 1, 1);
  const match = range.createTextFinder(String(runId))
    .matchEntireCell(true)
    .findNext();

  return match ? match.getRow() : 0;
}

function taproSignalColumnLetter_(columnNumber) {
  let value = Number(columnNumber);
  let letters = '';

  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }

  return letters;
}

function taproFormatSignalLogRow_(sheet, rowIndex, map) {
  const dateRanges = ['CreatedAt', 'Entry TriggeredAt', 'Exit TriggeredAt', 'UpdatedAt']
    .filter(function(header) { return map[header] !== undefined; })
    .map(function(header) {
      return taproSignalColumnLetter_(map[header] + 1) + rowIndex;
    });

  const numberRanges = [
    'Entry', 'SL', 'TP1', 'TPMost', 'Risk Distance', 'Reward Distance',
    'Planned RR', 'ATR', 'ATR Multiple', 'Spread', 'Current Price',
    'Trend Strength', 'QC Score', 'QC Threshold', 'Realized R'
  ]
    .filter(function(header) { return map[header] !== undefined; })
    .map(function(header) {
      return taproSignalColumnLetter_(map[header] + 1) + rowIndex;
    });

  if (dateRanges.length > 0) {
    sheet.getRangeList(dateRanges).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }

  if (numberRanges.length > 0) {
    sheet.getRangeList(numberRanges).setNumberFormat('0.0000');
  }

  if (map['Run ID'] !== undefined) {
    sheet.getRange(rowIndex, map['Run ID'] + 1).setNumberFormat('@');
  }
}

// COMPLETE REPLACEMENT FUNCTIONS ONLY — NOT THE WHOLE PROJECT.
// Remove the four original function definitions; retain all other code and constants.

/* TAPRO REALTIME PUSH — 2026-09-09 v1
 * REPLACE: checkAndSendPwaNotifications(), taproSendPushEvent_().
 * ADD the taproRealtime... helpers below once, at script top level.
 * Keep existing TAPRO_PUSH_* constants, helpers, secret and 15-minute trigger.
 * Requires the two observer replacements in Realtime-Observer-Functions.gs.
 * No market checks, AI calls, Line changes or browser reinstall required.
 */

// NEW: fail-safe entrypoint called AFTER the existing observer releases its lock.
function taproRealtimePushSafe_(runIds, mode) {
  try {
    return checkAndSendPwaNotifications({
      realtimeRunIds: Array.isArray(runIds) ? runIds : [],
      realtimeMode: mode === 'NEW_ORDER' ? 'NEW_ORDER' : 'FINAL'
    });
  } catch (error) {
    Logger.log('Realtime Push deferred; the existing notification trigger can retry.');
    return { ok: false, deferred: true };
  }
}

// REPLACE: existing timed trigger still calls this with no custom options.
// Realtime calls select only the requested Run IDs, not every sheet row.
function checkAndSendPwaNotifications(options) {
  var summary = { ok: true, accepted: 0, failed: 0, deferred: 0, skipped: 0, warnings: 0 };
  var deadline = Date.now() + 20000;
  var maxRequests = 20; // bounded fallback batch; unfinished rows stay pending
  var requests = 0;
  try {
    var props = PropertiesService.getScriptProperties();
    var secret = props.getProperty(TAPRO_PUSH_SECRET_PROPERTY);
    if (!secret) {
      Logger.log('Realtime Push: missing configured secret; notification rows stay pending.');
      summary.ok = false;
      summary.error = 'missing-push-secret';
      return summary;
    }
    var isRealtime = options && Array.isArray(options.realtimeRunIds);
    var mode = isRealtime && options.realtimeMode === 'NEW_ORDER' ? 'NEW_ORDER' : 'FINAL';
    var runIds = [];
    if (isRealtime) {
      runIds = options.realtimeRunIds.map(function(id) { return String(id || '').trim(); }).filter(Boolean);
    } else {
      var sheet = getSignalLogSheet();
      var headers = taproEnsurePushColumns_(sheet);
      var map = taproHeaderMap_(headers);
      var count = sheet.getLastRow() - 1;
      if (count > 0) {
        var rows = sheet.getRange(2, 1, count, headers.length).getValues();
        // Newest first: a historical failed row cannot starve new notifications.
        for (var i = rows.length - 1; i >= 0; i -= 1) {
          var row = rows[i];
          var id = taproText_(taproCell_(row, map, ['Run ID', 'RunId']));
          var outcome = taproText_(taproCell_(row, map, ['Outcome', 'Result'])).toUpperCase();
          var needsNew = !taproCell_(row, map, ['New Order NotifiedAt']) &&
            !/^(CANCELLED|CANCELED|NO_TRADE)$/.test(outcome);
          var needsFinal = /^(WIN|LOSS)$/.test(outcome) && !taproCell_(row, map, ['Final NotifiedAt']);
          if (id && (needsNew || needsFinal)) runIds.push(id);
        }
      }
    }
    runIds = Array.from(new Set(runIds));
    for (var r = 0; r < runIds.length; r += 1) {
      if (Date.now() >= deadline || requests >= maxRequests) { summary.deferred += runIds.length - r; break; }
      // An overdue NEW_ORDER is acknowledged first, before FINAL for that same run.
      var types = mode === 'NEW_ORDER' ? ['NEW_ORDER'] : ['NEW_ORDER', 'FINAL'];
      for (var t = 0; t < types.length; t += 1) {
        if (Date.now() >= deadline || requests >= maxRequests) { summary.deferred += 1; break; }
        var claim = taproRealtimeClaim_(runIds[r], types[t]);
        if (!claim.ready) {
          if (claim.deferred) summary.deferred += 1; else summary.skipped += 1;
          // Do not let FINAL overtake a NEW_ORDER still pending/retrying.
          if (types[t] === 'NEW_ORDER' && !claim.alreadyAccepted) break;
          continue;
        }
        requests += 1;
        // HTTP is outside the global ScriptLock. Other observers remain able to save.
        var result = taproRealtimeSend_(claim.payload, secret);
        var recorded = taproRealtimeComplete_(claim, result);
        if (result.accepted) summary.accepted += 1;
        else { summary.failed += 1; summary.ok = false; }
        if (result.warning) summary.warnings += 1;
        if (!recorded) summary.deferred += 1;
        if (!result.accepted || !recorded) break;
      }
    }
    return summary;
  } catch (error) {
    Logger.log('Realtime Push interrupted; pending rows will be checked by the existing trigger.');
    summary.ok = false;
    summary.error = 'push-dispatch-failed';
    return summary;
  }
}

// NEW: derive side from Entry/SL/TP1 when Trade Type is 'daytrade'.
// Never change the trade or its recorded outcome.
function taproRealtimePayload_(row, map, eventType) {
  var runId = taproText_(taproCell_(row, map, ['Run ID', 'RunId']));
  var username = taproText_(taproCell_(row, map, ['Username', 'User']));
  var symbol = taproText_(taproCell_(row, map, ['Symbol']));
  var outcome = taproText_(taproCell_(row, map, ['Outcome', 'Result'])).toUpperCase();
  var entry = taproNumberOrNull_(taproCell_(row, map, ['Entry']));
  var sl = taproNumberOrNull_(taproCell_(row, map, ['SL', 'Stop Loss']));
  var tp1 = taproNumberOrNull_(taproCell_(row, map, ['TP1']));
  if (!runId || !username || !symbol || ![entry, sl, tp1].every(function(v) {
    return typeof v === 'number' && isFinite(v) && v > 0;
  })) return null;
  var side = sl < entry && tp1 > entry ? 'BUY' : sl > entry && tp1 < entry ? 'SELL' : '';
  if (!side) return null;
  var explicitSide = taproText_(taproCell_(row, map, ['Side', 'Type', 'Trade Type']));
  if ((/\bbuy\b/i.test(explicitSide) && side !== 'BUY') ||
      (/\bsell\b/i.test(explicitSide) && side !== 'SELL')) return null;
  if (eventType === 'FINAL' && !/^(WIN|LOSS)$/.test(outcome)) return null;
  if (eventType === 'NEW_ORDER' && /^(CANCELLED|CANCELED|NO_TRADE)$/.test(outcome)) return null;
  var rr = taproNumberOrNull_(taproCell_(row, map, ['Planned RR', 'RR', 'Risk Reward']));
  if (rr === null || rr <= 0) rr = Math.abs(tp1 - entry) / Math.abs(entry - sl);
  return {
    runId: runId, username: username, symbol: symbol, side: side,
    entry: entry, sl: sl, tp1: tp1, rr: rr, eventType: eventType,
    outcome: eventType === 'FINAL' ? outcome : 'OPEN',
    createdAt: taproDateText_(taproCell_(row, map, ['CreatedAt', 'Created At']))
  };
}

// NEW: lease/retry state per username + run + event; never contains the API secret.
function taproRealtimeStateKey_(payload) {
  var key = payload.username.trim().toLowerCase() + '::' + payload.runId + '::' + payload.eventType;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key, Utilities.Charset.UTF_8);
  return 'TAPRO_RT_V1_' + Utilities.base64EncodeWebSafe(digest).replace(/=+$/, '');
}

// NEW: brief lock only to read current state and claim the event.
function taproRealtimeClaim_(runId, eventType) {
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    hasLock = lock.tryLock(1000);
    if (!hasLock) return { ready: false, deferred: true };
    var sheet = getSignalLogSheet();
    var headers = taproEnsurePushColumns_(sheet);
    var map = taproHeaderMap_(headers);
    var index = taproFindSignalRow_(sheet, runId);
    if (!index) return { ready: false };
    var row = sheet.getRange(index, 1, 1, headers.length).getValues()[0];
    var marker = eventType === 'NEW_ORDER' ? 'New Order NotifiedAt' : 'Final NotifiedAt';
    if (taproCell_(row, map, [marker])) return { ready: false, alreadyAccepted: true };
    if (eventType === 'FINAL' && !taproCell_(row, map, ['New Order NotifiedAt'])) {
      return { ready: false, deferred: true };
    }
    var payload = taproRealtimePayload_(row, map, eventType);
    if (!payload) {
      var outcome = taproText_(taproCell_(row, map, ['Outcome', 'Result'])).toUpperCase();
      if (eventType === 'NEW_ORDER' && /^(CANCELLED|CANCELED|NO_TRADE)$/.test(outcome)) {
        return { ready: false };
      }
      if (eventType === 'FINAL' && !/^(WIN|LOSS)$/.test(outcome)) return { ready: false };
      taproSetCell_(sheet, index, map, 'Push Last Error', eventType + ': invalid notification payload; not sent');
      return { ready: false };
    }
    var stateKey = taproRealtimeStateKey_(payload);
    var props = PropertiesService.getScriptProperties();
    var state = {};
    try { state = JSON.parse(props.getProperty(stateKey) || '{}'); } catch (error) {}
    if (!state || typeof state !== 'object') state = {};
    var now = Date.now();
    if (Number(state.leaseUntil || 0) > now || Number(state.nextAttemptAt || 0) > now) {
      return { ready: false, deferred: true };
    }
    var owner = Utilities.getUuid();
    var attempts = Math.min(1000000, Math.max(0, Number(state.attempts) || 0)) + 1;
    // Longer than an Apps Script execution: recover safely after an interrupted sender.
    props.setProperty(stateKey, JSON.stringify({ owner: owner, leaseUntil: now + 420000, attempts: attempts }));
    return { ready: true, payload: payload, marker: marker, stateKey: stateKey, owner: owner, attempts: attempts };
  } catch (error) {
    Logger.log('Realtime Push claim deferred.');
    return { ready: false, deferred: true };
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

// NEW: acknowledge by Run ID again, not a cached row number (rows may have moved).
// Only notification metadata is updated; no Outcome/Entry/SL/TP/QC changes.
function taproRealtimeComplete_(claim, result) {
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    hasLock = lock.tryLock(2000);
    if (!hasLock) return false;
    var props = PropertiesService.getScriptProperties();
    var state = JSON.parse(props.getProperty(claim.stateKey) || '{}');
    if (!state || state.owner !== claim.owner) return false;
    var sheet = getSignalLogSheet();
    var headers = taproEnsurePushColumns_(sheet);
    var map = taproHeaderMap_(headers);
    var index = taproFindSignalRow_(sheet, claim.payload.runId);
    if (!index) { props.deleteProperty(claim.stateKey); return false; }
    var row = sheet.getRange(index, 1, 1, headers.length).getValues()[0];
    var currentUser = taproText_(taproCell_(row, map, ['Username', 'User']));
    if (currentUser !== claim.payload.username) return false;
    var prefix = claim.payload.eventType + ':';
    var otherErrors = taproText_(taproCell_(row, map, ['Push Last Error'])).split('\n').filter(function(line) {
      return line && line.indexOf(prefix) !== 0;
    });
    if (result.accepted) {
      // 'NotifiedAt' means API accepted, NOT proof that every phone displayed it.
      if (!taproCell_(row, map, [claim.marker])) taproSetCell_(sheet, index, map, claim.marker, new Date());
      if (result.warning) otherErrors.push(prefix + ' ' + result.warning);
      taproSetCell_(sheet, index, map, 'Push Last Error', otherErrors.join('\n').slice(-2000));
      props.deleteProperty(claim.stateKey);
    } else {
      var delay = Math.min(3600000, 60000 * Math.pow(2, Math.min(6, claim.attempts - 1)));
      if (result.permanent) delay = 3600000;
      // Persist cooldown before the diagnostic cell; an interrupted write cannot spin.
      props.setProperty(claim.stateKey, JSON.stringify({ attempts: claim.attempts,
        nextAttemptAt: Date.now() + delay, leaseUntil: 0 }));
      otherErrors.push(prefix + ' ' + (result.error || 'send-failed') + ' — pending retry');
      taproSetCell_(sheet, index, map, 'Push Last Error', otherErrors.join('\n').slice(-2000));
    }
    return true;
  } catch (error) {
    Logger.log('Realtime Push acknowledgement deferred; server event key prevents duplicate events.');
    return false;
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

// NEW: existing authenticated API contract. No new event IDs on retry.
function taproRealtimeSend_(payload, secret) {
  try {
    if (!secret) return { accepted: false, permanent: true, error: 'missing-push-secret' };
    var response = UrlFetchApp.fetch(TAPRO_PUSH_ENDPOINT, {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + secret },
      payload: JSON.stringify(payload), muteHttpExceptions: true,
      followRedirects: false
    });
    var code = response.getResponseCode();
    if (code < 200 || code >= 300) return { accepted: false,
      permanent: code >= 400 && code < 500 && code !== 408 && code !== 429,
      error: 'HTTP ' + code };
    var body;
    try { body = JSON.parse(response.getContentText()); }
    catch (error) { return { accepted: false, error: 'invalid-json-response' }; }
    if (!body || body.ok !== true) return { accepted: false, error: 'API-not-acknowledged' };
    var expected = payload.username.trim().toLowerCase() + '::' + payload.runId + '::' + payload.eventType;
    if (body.eventKey && body.eventKey !== expected) return { accepted: false, error: 'event-key-mismatch' };
    var warning = '';
    if (body.duplicate === true) {
      warning = 'API already accepted this event; device delivery is unconfirmed';
    } else if (Number(body.failed || 0) > 0) {
      warning = 'API accepted; ' + Number(body.failed) + ' device sends failed. Server-side retry required';
    } else if (body.matched !== undefined && Number(body.matched) === 0) {
      warning = 'API accepted but no subscribed device matched this user';
    }
    return { accepted: true, warning: warning };
  } catch (error) {
    // Do not log secrets, payloads, auth headers or remote response bodies.
    return { accepted: false, error: 'network-or-fetch-error' };
  }
}

// REPLACE: preserve Boolean return type used by existing test/helper functions.
function taproSendPushEvent_(payload, secret) {
  var result = taproRealtimeSend_(payload, secret);
  if (!result.accepted) Logger.log('TAPRO Push: ' + result.error);
  else if (result.warning) Logger.log('TAPRO Push: ' + result.warning);
  return result.accepted;
}


/* REPLACE these TWO observer functions only, preserving all original analysis/result logic.
 * Add Realtime-Push-Support.gs functions before enabling these hooks.
 * Originals verified against the live editor on 2026-09-09.
 */

function saveSignalSnapshot(payload) {
  let lock = null;
  let hasLock = false;
  let ownsLock = false;
  let realtimeSavedRunId = null;

  try {
    if (!payload || !payload.runId) {
      Logger.log('SignalLog skipped: missing runId');
      return false;
    }

    lock = LockService.getScriptLock();
    hasLock = lock.hasLock();
    if (!hasLock) { hasLock = lock.tryLock(5000); ownsLock = hasLock; }
    if (!hasLock) {
      Logger.log('SignalLog skipped: lock timeout for ' + payload.runId);
      return false;
    }

    const sheet = getSignalLogSheet();
    const schema = taproSignalHeaderMap_(sheet);
    const existingRow = taproFindSignalRow_(sheet, payload.runId);
    const row = existingRow
      ? sheet.getRange(existingRow, 1, 1, schema.headers.length).getValues()[0]
      : new Array(schema.headers.length).fill('');

    const alerts = Array.isArray(payload.alerts) ? payload.alerts : [];
    const entryAlert = alerts.find(function(alert) { return alert.alertType === 'Entry'; });
    const slAlert = alerts.find(function(alert) { return alert.alertType === 'SL'; });
    const tp1Alert = alerts.find(function(alert) { return alert.alertType === 'TP1'; });

    const entry = taproSignalNumber_(entryAlert && entryAlert.price);
    const sl = taproSignalNumber_(slAlert && slAlert.price);
    const tp1 = taproSignalNumber_(tp1Alert && tp1Alert.price);

    const riskDistance = entry !== '' && sl !== '' ? Math.abs(entry - sl) : '';
    const rewardDistance = entry !== '' && tp1 !== '' ? Math.abs(tp1 - entry) : '';

    const qc = payload.qcResult || {};
    const metrics = qc.metrics || {};
    const breakdown = qc.breakdown || {};
    const primaryTrend = payload.primaryTrend || {};
    const createdAt = payload.createdAt instanceof Date
      ? payload.createdAt
      : new Date(Date.now() + (typeof TIME_OFFSET_MS === 'number' ? TIME_OFFSET_MS : 0));

    const plannedRR = Number.isFinite(Number(metrics.rr1))
      ? Number(metrics.rr1)
      : (riskDistance !== '' && riskDistance > 0 && rewardDistance !== ''
          ? rewardDistance / riskDistance
          : '');

    taproSignalPut_(row, schema.map, 'Run ID', String(payload.runId));
    taproSignalPut_(row, schema.map, 'Username', taproSignalText_(payload.username));
    taproSignalPut_(row, schema.map, 'CreatedAt', createdAt);
    taproSignalPut_(row, schema.map, 'Symbol', taproSignalText_(payload.symbol));
    taproSignalPut_(row, schema.map, 'Trade Type',
      taproSignalText_(payload.tradeType || (entryAlert && entryAlert.type)));
    taproSignalPut_(row, schema.map, 'Model', taproSignalText_(payload.model));
    taproSignalPut_(row, schema.map, 'Code Version', TAPRO_SIGNAL_CODE_VERSION);

    taproSignalPut_(row, schema.map, 'Entry', entry);
    taproSignalPut_(row, schema.map, 'SL', sl);
    taproSignalPut_(row, schema.map, 'TP1', tp1);
    // Historical column retained; no extra target is manufactured for new plans.
    if (!existingRow) taproSignalPut_(row, schema.map, 'TPMost', '');
    const review=payload.planReview||entryAlert?.planReview||null;
    if(review){
      taproSignalPut_(row,schema.map,'Entry Assessment',taproSafeEvidenceCell_(review.entry?.assessment));
      taproSignalPut_(row,schema.map,'SL Assessment',taproSafeEvidenceCell_(review.sl?.assessment));
      taproSignalPut_(row,schema.map,'TP Assessment',taproSafeEvidenceCell_(review.tp?.assessment));
      taproSignalPut_(row,schema.map,'Plan Review JSON',taproSignalJson_(review));
    }
    taproSignalPut_(row, schema.map, 'Risk Distance', riskDistance);
    taproSignalPut_(row, schema.map, 'Reward Distance', rewardDistance);
    taproSignalPut_(row, schema.map, 'Planned RR', plannedRR);

    taproSignalPut_(row, schema.map, 'ATR', taproSignalNumber_(payload.atr));
    taproSignalPut_(row, schema.map, 'ATR Multiple', taproSignalNumber_(metrics.atrMultiple));
    taproSignalPut_(row, schema.map, 'Spread', taproSignalNumber_(payload.spread));
    taproSignalPut_(row, schema.map, 'Current Price', taproSignalNumber_(payload.currentPrice));

    taproSignalPut_(row, schema.map, 'Trend',
      taproSignalText_(primaryTrend.trend || metrics.trend));
    taproSignalPut_(row, schema.map, 'Trend Strength',
      taproSignalNumber_(primaryTrend.strength !== undefined
        ? primaryTrend.strength
        : metrics.trendStrength));
    taproSignalPut_(row, schema.map, 'Pullback Ready',
      payload.pullbackReady === true ? 'TRUE' :
      payload.pullbackReady === false ? 'FALSE' : '');

    taproSignalPut_(row, schema.map, 'QC Score',
      taproSignalNumber_(qc.percentage !== undefined ? qc.percentage : qc.score));
    taproSignalPut_(row, schema.map, 'QC Threshold', taproSignalNumber_(qc.threshold));
    taproSignalPut_(row, schema.map, 'QC Version', taproSignalText_(qc.version));
    taproSignalPut_(row, schema.map, 'QC Reasons', taproSignalText_(qc.reasons));
    taproSignalPut_(row, schema.map, 'QC Notes', taproSignalText_(qc.contextNotes));
    taproSignalPut_(row, schema.map, 'QC Trend Score', taproSignalNumber_(breakdown.trend));
    taproSignalPut_(row, schema.map, 'QC ATR Score', taproSignalNumber_(breakdown.atr));
    taproSignalPut_(row, schema.map, 'QC TP1 Score', taproSignalNumber_(breakdown.tp1Quality));
    taproSignalPut_(row, schema.map, 'QC Entry Score', taproSignalNumber_(breakdown.entryDistance));
    taproSignalPut_(row, schema.map, 'QC Sanity Score', taproSignalNumber_(breakdown.sanity));
    taproSignalPut_(row, schema.map, 'QC Breakdown JSON', taproSignalJson_(breakdown));

    taproSignalPut_(row, schema.map, 'Bangkok Hour',
      Number(Utilities.formatDate(createdAt, 'Asia/Bangkok', 'H')));
    taproSignalPut_(row, schema.map, 'Weekday',
      Utilities.formatDate(createdAt, 'Asia/Bangkok', 'EEE'));

    if (!existingRow) {
      taproSignalPut_(row, schema.map, 'Entry Status',
        taproSignalText_((entryAlert && entryAlert.status) || 'Pending'));
      taproSignalPut_(row, schema.map, 'Exit Status', 'WAITING');
      taproSignalPut_(row, schema.map, 'Outcome', 'OPEN');
    }

    taproSignalPut_(row, schema.map, 'UpdatedAt', new Date());

    const targetRow = existingRow || sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, schema.headers.length).setValues([row]);
    taproNativeObserveRowSafe_(schema.headers,row);
    realtimeSavedRunId = String(payload.runId);
    taproFormatSignalLogRow_(sheet, targetRow, schema.map);

    Logger.log('SignalLog saved: ' + payload.runId);
    return true;
  } catch (error) {
    Logger.log('SignalLog save failed: ' + error.message);
    return false;
  } finally {
    if (lock && ownsLock) lock.releaseLock();
    try { taproNativeFlushSafe_(); } catch (nativePushError) {}
    if (realtimeSavedRunId) {
      try { taproRealtimePushSafe_([realtimeSavedRunId], 'NEW_ORDER'); }
      catch (pushError) { Logger.log('Realtime Push deferred; snapshot remains saved.'); }
    }
  }
}

function updateSignalLogFromTriggeredAlerts(triggeredAlerts) {
  if (!Array.isArray(triggeredAlerts) || triggeredAlerts.length === 0) return false;

  let lock = null;
  let hasLock = false;
  const realtimeFinalRunIds = [];

  try {
    lock = LockService.getScriptLock();
    hasLock = lock.tryLock(5000);
    if (!hasLock) {
      Logger.log('SignalLog event update skipped: lock timeout');
      return false;
    }

    const sheet = getSignalLogSheet();
    const schema = taproSignalHeaderMap_(sheet);
    const grouped = {};

    triggeredAlerts.forEach(function(alert) {
      if (!alert || !alert.runId) return;
      const key = String(alert.runId);
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(alert);
    });

    Object.keys(grouped).forEach(function(runId) {
      const events = grouped[runId];
      const rowIndex = taproFindSignalRow_(sheet, runId);
      if (!rowIndex) {
        Logger.log('SignalLog event skipped; row not found: ' + runId);
        return;
      }

      const row = sheet.getRange(rowIndex, 1, 1, schema.headers.length)
        .getValues()[0];

      let latestEventDate = null;
      const triggerSources = [];

      events.forEach(function(event) {
        const eventDate = Number.isFinite(Number(event.triggerTs))
          ? new Date(Number(event.triggerTs) * 1000)
          : new Date();

        if (!latestEventDate || eventDate.getTime() > latestEventDate.getTime()) {
          latestEventDate = eventDate;
        }

        if (event.triggerSource) triggerSources.push(String(event.triggerSource));

        if (event.alertType === 'Entry') {
          taproSignalPut_(row, schema.map, 'Entry Status', 'Triggered');
          taproSignalPut_(row, schema.map, 'Entry TriggeredAt', eventDate);
        }

        if (['SL', 'TP1', 'TP2', 'TP3', 'TPMost'].indexOf(event.alertType) !== -1) {
          taproSignalPut_(row, schema.map, 'Exit TriggeredAt', eventDate);
        }
      });

      const symbol = events[0] && events[0].symbol;
      let summary = { result: 'Unknown' };
      try {
        summary = generateOrderSummary(runId, symbol);
      } catch (summaryError) {
        Logger.log('SignalLog summary failed: ' + summaryError.message);
      }

      const summaryResult = String(summary.result || 'Unknown');
      const entryStatus = String(taproSignalGet_(row, schema.map, 'Entry Status') || '');
      const entryWasTriggered = entryStatus === 'Triggered' ||
        events.some(function(event) { return event.alertType === 'Entry'; });

      let outcome = 'OPEN';
      let realizedR = '';

      if (summaryResult === 'ตกรถ') {
        outcome = 'NO_TRADE';
      } else if (summaryResult === 'SL' && entryWasTriggered) {
        outcome = 'LOSS';
        realizedR = -1;
      } else if (
        entryWasTriggered &&
        ['TP1', 'TP2', 'TP3', 'TPMost'].indexOf(summaryResult) !== -1
      ) {
        outcome = 'WIN';
        realizedR = taproSignalNumber_(
          taproSignalGet_(row, schema.map, 'Planned RR')
        );
      }

      taproSignalPut_(row, schema.map, 'Exit Status', summaryResult);
      taproSignalPut_(row, schema.map, 'Outcome', outcome);
      taproSignalPut_(row, schema.map, 'Realized R', realizedR);
      taproSignalPut_(row, schema.map, 'Trigger Source',
        Array.from(new Set(triggerSources)).join(' | '));
      taproSignalPut_(row, schema.map, 'UpdatedAt', latestEventDate || new Date());

      sheet.getRange(rowIndex, 1, 1, schema.headers.length).setValues([row]);
      taproNativeObserveRowSafe_(schema.headers,row);
      if (outcome === 'WIN' || outcome === 'LOSS') realtimeFinalRunIds.push(runId);
      taproFormatSignalLogRow_(sheet, rowIndex, schema.map);
    });

    return true;
  } catch (error) {
    Logger.log('SignalLog event update failed: ' + error.message);
    return false;
  } finally {
    if (lock && hasLock) lock.releaseLock();
    try { taproNativeFlushSafe_(); } catch (nativePushError) {}
    if (realtimeFinalRunIds.length) {
      try { taproRealtimePushSafe_(Array.from(new Set(realtimeFinalRunIds)), 'FINAL'); }
      catch (pushError) { Logger.log('Realtime Push deferred; outcomes remain saved.'); }
    }
  }
}

function markSignalLogExpired(runId, symbol) {
  let lock = null;
  let hasLock = false;

  try {
    lock = LockService.getScriptLock();
    hasLock = lock.tryLock(3000);
    if (!hasLock) return false;

    const sheet = getSignalLogSheet();
    const schema = taproSignalHeaderMap_(sheet);
    const rowIndex = taproFindSignalRow_(sheet, runId);
    if (!rowIndex) return false;

    const row = sheet.getRange(rowIndex, 1, 1, schema.headers.length)
      .getValues()[0];

    taproSignalPut_(row, schema.map, 'Entry Status', 'Not Filled');
    taproSignalPut_(row, schema.map, 'Exit Status', 'Expired');
    taproSignalPut_(row, schema.map, 'Outcome', 'CANCELLED');
    taproSignalPut_(row, schema.map, 'Realized R', '');
    taproSignalPut_(row, schema.map, 'UpdatedAt', new Date());

    sheet.getRange(rowIndex, 1, 1, schema.headers.length).setValues([row]);
      taproNativeObserveRowSafe_(schema.headers,row);
    taproFormatSignalLogRow_(sheet, rowIndex, schema.map);

    Logger.log('SignalLog expired: ' + runId + ' / ' + symbol);
    return true;
  } catch (error) {
    Logger.log('SignalLog expire update failed: ' + error.message);
    return false;
  } finally {
    if (lock && hasLock) lock.releaseLock();
  }
}

/** FULL REPLACEMENT: checkAndCancelStaleOrders() */
function checkAndCancelStaleOrders() {
  // Legacy trigger entry point: replay fills first, then apply the single frozen TTL.
  return taproMonitorLifecycle_();
}

function checkAllAlerts(lockAlreadyHeld = false, closeSession = false) {
  const result=taproMonitorLifecycle_(lockAlreadyHeld === true, closeSession === true);
  if(typeof taproObserveAllindySharedSafe_==='function')taproObserveAllindySharedSafe_(lockAlreadyHeld === true);
  return result;
}

/** FULL REPLACEMENT: processAnalysisWithDetailedLog() */
function taproProcessAnalysis_(
  tradeType,
  symbol,
  username,
  model = DEFAULT_AI_MODEL,
  qcMin = null,
  trace = null
) {

  const t0             = Date.now();
  const maxRetries     = (typeof Retries === 'number' && Retries > 0) ? Retries : 1;
  const usedModel      = model || DEFAULT_AI_MODEL;
  const qcThresholdReq = (qcMin === null ? null : (typeof qcMin === 'number' ? qcMin : QC_PASS_MIN));
  const runId          = `RUN-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
  if (trace) trace.runId = runId;
  taproTrace_(trace,'START',{tradeType,model:usedModel});

  const GUARD = {
    SPREAD_MULT_BASE     : 1.5,
    SPREAD_MULT_HIGH_VOL : 1.8,
    SPREAD_MULT_LOW_VOL  : 1.2,
    ATR_RELAX            : 0.85,
    ATR_FLOOR            : 0.03
  };

  let attempts     = 0;
  let finalAlerts  = null;
  let finalQc      = null;
  let finalLevelAssessments = null;
  let finalPlanSnapshot = null;
  let lastQc       = null;
  let failReasons  = [];
  let totalCostUsd = 0;

  L('================= NEW RUN =================');
  L(`Model     : ${usedModel}`);
  L(`QC target : ${qcThresholdReq ?? 'Dynamic'}`);
  L(`Run ID    : ${runId}`);
  L(`Retries   : ${maxRetries}`);

  if (RUN_CACHE.runId !== runId) {
    RUN_CACHE.runId = runId;
    RUN_CACHE.candles = new Map();
    if(typeof taproMt5ResetRun_==='function')taproMt5ResetRun_();
  }

  if (!isValidSymbol(symbol)) {
    taproTrace_(trace,'INPUT',{code:'INVALID_SYMBOL'});
    const msg = `⚠️ ${symbol} ไม่ใช่สัญลักษณ์ที่รองรับ`;
    sendToSlack(msg);
    return { success: false, message: msg };
  }

  const analysisNews = taproNewsCheck_(symbol);
  if (!analysisNews.canTrade) {
    const skipped = taproNewsSkipResult_(symbol, analysisNews);
    taproTrace_(trace,'NEWS',skipped.news);
    L(skipped.message);
    return skipped;
  }

  const tf = getAnalysisTfPack(tradeType, symbol);

  // ★ CHANGED: ใช้ getAnalysisDataCached (เฉพาะแท่งที่ปิดแล้ว) สำหรับข้อมูลวิเคราะห์
  //            priceData (spot probe) ยังใช้ getForexDataCached ตามเดิม
  const structuralData   = tf.s.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const confirmationData = tf.c.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const entryData        = tf.e.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const priceData        = tf.p.map(t => getForexDataCached(symbol, t)).filter(Boolean);

  if (!structuralData.length || !confirmationData.length || !entryData.length) {
    taproTrace_(trace,'DATA',{code:'INCOMPLETE_CANDLES'});
    return { success: false, status:'DATA_INSUFFICIENT', message: 'Incomplete candle data' };
  }

  const analysisData=[...structuralData,...confirmationData,...entryData];
  const checkSnapshot=stage=>{
    const freshness=checkAnalysisFreshness(analysisData,3,symbol);
    if(freshness.ok)return null;
    const msg = `⏸️ ข้อมูลไม่สดพอสำหรับวิเคราะห์ ${symbol}: ${freshness.reasons.join(' | ')}`;
    L(msg);
    taproTrace_(trace,'DATA',{code:'STALE_OR_INVALID_CANDLES',check:stage,reasons:freshness.reasons});
    return {success:false,skipped:true,status:'DATA_STALE',message:msg,alerts:[],aiSkipped:true};
  };
  const stale=checkSnapshot('LOAD');
  if(stale)return stale;

  if(typeof taproMt5Enabled_==='function' && taproMt5Enabled_(symbol) && getCurrentPrice(symbol)===null) {
    taproTrace_(trace,'DATA',{code:'MT5_FRESH_QUOTE_UNAVAILABLE'});
    return {success:false,status:'DATA_INSUFFICIENT',message:'MT5 quote unavailable; no AI call or new order'};
  }
  const atr = getAdaptiveATR(symbol, tradeType);
  if (!atr) {
    taproTrace_(trace,'DATA',{code:'ATR_UNAVAILABLE'});
    return { success: false, status:'DATA_INSUFFICIENT', message: 'Unable to calculate ATR' };
  }

  const atrPctForGuard = atrPercentile(entryData[0]?.candles || []);
  const indicators = calculateIndicators(entryData[0].candles, tradeType, atr);

  // วิเคราะห์เทรนด์ภาพรวมไว้ก่อน (ใช้สำหรับ enforce)
  const ms = analyzeMarketStructure(structuralData, confirmationData);
  const primaryTrend = getPrimaryTrendBias(symbol);
  taproTrace_(trace,'DATA',{atr,htfReady:primaryTrend.dataReady,trend:primaryTrend.trend,strength:primaryTrend.strength});
  L('HTF_DATA ' + JSON.stringify({ready:primaryTrend.dataReady, reason:primaryTrend.dataReason, counts:primaryTrend.candleCounts}));
  if (!primaryTrend.dataReady) {
    const message = '⏸️ ' + symbol + ' | ข้อมูล HTF ไม่พร้อม: ' + primaryTrend.dataReason;
    L(message);
    return {success:false, completed:true, skipped:true, status:'DATA_INSUFFICIENT', alerts:[], message};
  }
  const pullbackReady = hasValuePullback(entryData, primaryTrend, atr, symbol);

  L(`🧭 HTF bias=${primaryTrend.trend} strength=${primaryTrend.strength} | pullbackReady=${pullbackReady}`);

  // trend อ่อนมาก = ข้ามรอบ
  if (primaryTrend.trend === 'Neutral' && primaryTrend.strength < PRIMARY_TREND_WEAK_SKIP) {
    L('⚠️ HTF trend อ่อน/Neutral — ยังคงวิเคราะห์ต่อ (ไม่ Skip)');
    // ไม่ return แล้ว ให้ผ่านต่อไป
  }

  // For a Limit, the future pullback is the entry mechanism, not a failure reason.
  if (primaryTrend.isStrong && !pullbackReady) {
    L('PENDING_CONTEXT: pullback has not occurred; evaluate supported future Limit zones without claiming a hold');
  }

  while (attempts < maxRetries) {
    attempts++;

    const candidateTrace=trace||{events:[]};
    const prompt = generateAdvancedMultiTimeframePrompt(
      symbol,
      structuralData,
      confirmationData,
      entryData,
      tradeType,
      atr,
      null,
      failReasons,
      candidateTrace,
      username
    );

    finalPlanSnapshot=candidateTrace.paperSnapshot||null;
    if(typeof taproCandidatePreflight_==='function') {
      const preflight=taproCandidatePreflight_(finalPlanSnapshot,qcThresholdReq);
      if(preflight.skip) {
        taproTrace_(trace,'PRE_AI',{code:'NO_ADMISSIBLE_CANDIDATES',...preflight});
        L('⏸️ ไม่มีชุด Entry/SL/TP ผ่านกฎ — เก็บ Paper โดยไม่เรียก AI | '+taproPreflightThaiSummary_(preflight.diagnostics));
        const result=buildNoTradeResult_({reason:taproPreflightThaiSummary_(preflight.diagnostics),alerts:[]},symbol,usedModel,runId,totalCostUsd);
        return {...result,reasonCode:'NO_ADMISSIBLE_CANDIDATES',aiSkipped:true,candidatePreflight:preflight};
      }
    }

    // A candle may have closed while ranking plans. Recheck the snapshot
    // locally before spending a cooldown slot or making a paid request.
    if(taproIsXauUsd_(symbol)) {
      const rolled=checkSnapshot('PRE_AI');
      if(rolled)return rolled;
    }
    // Automatic scheduler holds the script lock throughout this reservation.
    // Reserve before network I/O; provider failure cannot cause rapid paid retries.
    if(trace?.automaticAiReservation && !trace.automaticAiReserved) {
      const props=PropertiesService.getScriptProperties(), now=Date.now();
      if(!taproClaimAnalysisSlot_(props,now)) {
        const last=Number(props.getProperty('TAPRO_LAST_ANALYSIS_AT')||props.getProperty('autoAnalyzeLastRun')||0);
        const remaining=Math.max(0,Math.ceil((last+taproPolicy_().intervalMs-now)/60000));
        taproTrace_(trace,'PRE_AI',{code:'AI_COOLDOWN',remainingMinutes:remaining});
        L('⏳ พบแผนที่ผ่านเบื้องต้น แต่ AI cooldown เหลือประมาณ '+remaining+' นาที');
        return {success:false,skipped:true,status:'AI_COOLDOWN',alerts:[],message:'AI cooldown',aiSkipped:true};
      }
      trace.automaticAiReserved=true;
      props.setProperty('autoAnalyzeLastRun',String(now));
      taproTrace_(trace,'PRE_AI',{code:'AI_SLOT_RESERVED'});
    }
    const llm = callaiAPI(usedModel, prompt, 0.15, 0.80);
    taproTrace_(trace,'MODEL',{profile:llm?.model_profile||null,effort:llm?.reasoning_effort||null,
      structured:llm?.structured_output||false,attempts:llm?.attempts||0,cost:llm?.cost||0,
      reasonCode:llm?.model_reason_code||null,setupMode:llm?.model_setup_mode||null});
    if (llm?.usage) {
      const cost = calcCost(llm.usage, usedModel);
      totalCostUsd += cost;
      L(`💰 LLM Cost: $${cost.toFixed(4)} (Total: $${totalCostUsd.toFixed(4)})`);
    }
    if (!llm?.content) {
      taproTrace_(trace,'AI',{attempt:attempts,code:'EMPTY_OR_FAILED_RESPONSE'});
      failReasons.push(llm?.error || 'LLM ไม่ได้ส่ง final content กลับมา');
      continue;
    }

    const txt = transformMessage(llm.content);
    const selectedSetupMode = llm?.model_setup_mode || taproReadSetupMode_(llm.content);

    // ตรวจ limit rule เบื้องต้นจากข้อความ
    try {
      const typeM  = /TypeOrder\s*:\s*([A-Za-z ]+)/i.exec(txt);
      const entryM = /Entry\s*:\s*([\d.,]+)/i.exec(txt);
      const nowPx  = priceData[0]?.candles[0]?.c ?? getCurrentPrice(symbol);
      if (typeM && entryM && nowPx !== null) {
        const ordType = typeM[1].trim().toLowerCase();
        const entryPx = parseFloat(entryM[1].replace(/[, ]/g, ''));
        if (ordType === 'buy limit'  && entryPx >= nowPx)
          failReasons.push(`Buy-Limit ต้องต่ำกว่า Current (${entryPx} ≥ ${nowPx})`);
        if (ordType === 'sell limit' && entryPx <= nowPx)
          failReasons.push(`Sell-Limit ต้องสูงกว่า Current (${entryPx} ≤ ${nowPx})`);
      }
    } catch (e) { /* ignore */ }

    try {if(typeof taproAuditModelSummary_==='function')taproTrace_(trace,'MODEL_SUMMARY',{
      attempt:attempts,decision:taproAuditModelSummary_(llm.content)});} catch(_) {}
    const parsed = parseAIAnalysisResult_(
      llm.content, symbol, tradeType, runId,
      structuralData, confirmationData, atr
    );
    if (parsed.status === 'NO_TRADE') {
      const searchEvent=trace?.events?.filter(e=>e.stage==='CANDIDATES').slice(-1)[0];
      taproTrace_(trace,'AI',{attempt:attempts,code:'NO_TRADE',admissibleCount:searchEvent?.admissibleCount||0,
        classification:searchEvent?.admissibleCount>0?'AI_DECLINED_ADMISSIBLE_CANDIDATES':'NO_ADMISSIBLE_CANDIDATES',
        reason:String(parsed.reason||'').slice(0,1800)});
      const result = buildNoTradeResult_(parsed, symbol, usedModel, runId, totalCostUsd);
      L(result.message);
      return result;
    }
    if (parsed.status !== 'VALID') {
      taproTrace_(trace,'PARSE',{attempt:attempts,code:'REJECTED',reasons:[parsed.reason]});
      failReasons.push(parsed.reason);
      L('AI OUTPUT REJECTED: ' + parsed.reason);
      continue;
    }
    let alerts = parsed.alerts;
    taproTrace_(trace,'PARSE',{attempt:attempts,code:'VALID'});
    try {taproTrace_(trace,'MODEL_PLAN',{attempt:attempts,mode:selectedSetupMode,
      alerts:alerts.map(a=>({type:a.type,alertType:a.alertType,price:a.price})),
      assessments:llm.model_level_assessments||taproReadLevelAssessments_(llm.content)});} catch(_) {}
    const parsedEntry = alerts.find(a => a.alertType === 'Entry');
    if (parsedEntry &&
        primaryTrend.strength >= PRIMARY_TREND_STRONG &&
        isCounterTrendType(parsedEntry.type, primaryTrend)) {
      failReasons.push(
        `Counter-trend candidate vs strong HTF ${primaryTrend.trend} (${primaryTrend.strength}) — allow to QC`
      );
      L(`⚠️ Counter-trend candidate detected: ${parsedEntry.type} vs ${primaryTrend.trend} HTF`);
    }

    // บังคับให้ "ตามเทรนด์" โดย re-prompt LLM (ไม่ใช้ RR ตายตัว)
    const enforced = enforceWithTrendOrReject(
      alerts, primaryTrend, symbol,
      structuralData, confirmationData, entryData,
      tradeType, atr, usedModel, selectedSetupMode
    );

    if (enforced?.rejected) {
      taproTrace_(trace,'DIRECTION',{attempt:attempts,code:enforced.note});
      failReasons.push(enforced.note || 'trend-rejected');
      L(`⛔ Enforce rejected (${enforced.note || 'n/a'})`);
      continue;
    }

    if (enforced?.alerts && enforced.changed) {
      alerts = enforced.alerts;
      L(`🔁 Enforced-with-trend (${enforced.note})`);
    } else {
      L(`ℹ️ Enforce skipped (${enforced?.note || 'n/a'})`);
    }

    // ===== Hard-Guard: SL distance (Spread + ATR) ตามสภาวะตลาด =====
    try {
      const entryObj = alerts.find(a => a.alertType === 'Entry');
      const slObj    = alerts.find(a => a.alertType === 'SL');
      if (!entryObj || !slObj) {
        failReasons.push('ไม่พบ Entry/SL ในชุดสัญญาณ');
        continue;
      }

      const slDist   = Math.abs(entryObj.price - slObj.price);
      const spread   = getSymbolSpread(symbol) || 0;

      const baseRule = ATR_RULES[tradeType] || { min: 0.30, tolerance: 0.25 };
      const tolMin   = baseRule.min * (baseRule.tolerance ?? 0.0);
      let   minATR   = (atr || 0) * Math.max(GUARD.ATR_FLOOR, (baseRule.min - tolMin) * GUARD.ATR_RELAX);

      let spreadMult = GUARD.SPREAD_MULT_BASE;
      if (atrPctForGuard >= 0.70) spreadMult = GUARD.SPREAD_MULT_HIGH_VOL;
      else if (atrPctForGuard <= 0.30) spreadMult = GUARD.SPREAD_MULT_LOW_VOL;

      const minSpread = spread * spreadMult;
      const minRequired = Math.max(minATR, minSpread);

      if (slDist < minRequired) {
        taproTrace_(trace,'RISK',{attempt:attempts,code:'SL_TOO_CLOSE',slDist,minRequired});
        failReasons.push(
          `SL ใกล้เกิน: Δ=${formatDecimal(symbol, slDist)} < min ${formatDecimal(symbol, minRequired)} ` +
          `(spread≥${spreadMult.toFixed(1)}×, ATR guard)`
        );
        continue;
      }
    } catch(e) { /* ignore */ }

    // เช็ค TPMost/TP order ตามเดิม (ความปลอดภัย)
    try {
      const entryObj = alerts.find(a => a.alertType === 'Entry');
      if (entryObj) {
        const isBuy  = /buy/i.test(entryObj.type);
        const tpArr  = alerts
          .filter(a => /^TP[1-3]$/.test(a.alertType))
          .sort((a, b) => a.alertType.localeCompare(b.alertType));
        const tpMost = alerts.find(a => a.alertType === 'TPMost');

        tpArr.forEach(tp => {
          const wrong = isBuy
            ? tp.price <= entryObj.price
            : tp.price >= entryObj.price;
          if (wrong) failReasons.push(`TP${tp.alertType.slice(-1)} อยู่ฝั่งเดียวกับ SL`);
        });

        if (tpArr.length === 3) {
          const inOrder = isBuy
            ? (tpArr[0].price < tpArr[1].price && tpArr[1].price < tpArr[2].price)
            : (tpArr[0].price > tpArr[1].price && tpArr[1].price > tpArr[2].price);
          if (!inOrder) failReasons.push('ลำดับ TP1-TP2-TP3 ไม่ถูกต้อง');
        }

        if (tpMost && !tpArr.some(tp => tp.price === tpMost.price))
          failReasons.push('TPMost ต้องตรงกับหนึ่งใน TP1-3');
      }
    } catch (e) { /* ignore */ }

    // ===== QC รวม (ของเดิม) =====
    const qc = debugQualityCheck(
      alerts,
      symbol,
      structuralData,
      confirmationData,
      entryData,
      atr,
      tradeType,
      indicators,
      qcThresholdReq,
      selectedSetupMode
    );
    lastQc = qc;
    taproTrace_(trace,'QC',{attempt:attempts,ok:qc.ok,score:qc.score,threshold:qc.threshold,
      reasons:qc.reasons,penalties:qc.breakdown.penalties,opposingBreak:qc.breakdown.opposingBreak,
      mode:qc.metrics.setupAdmission?.mode || selectedSetupMode,
      admission:qc.metrics.setupAdmission,
      entryDistanceATR:Math.abs(qc.metrics.spot-alerts.find(a=>a.alertType==='Entry')?.price)/atr});

    if (qc.ok) {
      finalAlerts = alerts;
      finalQc     = qc;
      finalLevelAssessments = llm.model_level_assessments || taproReadLevelAssessments_(llm.content);
      break;
    }
    failReasons = qc.reasons || [];
  }

  if (!finalAlerts) {
    const reasons = Array.from(
      new Set([
        ...(lastQc?.hardReasons || lastQc?.reasons || []),
        ...(failReasons || [])
      ])
    ).filter(Boolean).slice(0, 8);

    if (reasons.length === 0) {
      reasons.push('ไม่สามารถประมวลผล QC ได้ (อาจ parse ข้อมูลไม่สำเร็จ)');
    }

    const pct  = lastQc?.percentage != null
      ? lastQc.percentage.toFixed(1) + ' %'
      : '0 %';
    const need = lastQc?.threshold  != null
      ? lastQc.threshold + ' %'
      : QC_PASS_MIN + ' %';

    const reasonLines = reasons.map((r, i) => `${i + 1}. ${r}`).join('\n');

    const failMsg =
`❌ *${symbol}* | QC *ไม่ผ่าน*
คะแนน ${pct} (ต้อง ≥ ${need})

สาเหตุ:
${reasonLines}

Model: ${usedModel}
Attempt ${attempts}/${maxRetries} | Cost $${totalCostUsd.toFixed(4)}`;

    L(failMsg);
    return { success: false, status:'ANALYSIS_REJECTED', message: failMsg, qcResult: lastQc, cost:totalCostUsd };
  }

  // Recheck primary prices against a new quote after model/QC latency. No forced repricing.
  if(typeof taproMt5InvalidateQuote_==='function'&&taproMt5Enabled_(symbol)) {
    taproMt5InvalidateQuote_();
  }
  const publishGate = softGateCoreSetup(finalAlerts, symbol, entryData, atr, tradeType);
  const liveApproach=taproPublicationPreflight_(finalAlerts,symbol,atr);
  taproTrace_(trace,'LIVE_APPROACH_PREFLIGHT',liveApproach);
  if(!liveApproach.ok){publishGate.reasons.push(liveApproach.reason);publishGate.ok=false;}
  const publicationRisk=taproPlannedRiskReasons_(finalQc.metrics.setupAdmission,finalAlerts,symbol,atr,
    publishGate.metrics.spread,finalQc.metrics.institutionalContext,entryData);
  if(publicationRisk.length){publishGate.reasons.push(...publicationRisk);publishGate.ok=false;}
  if (!publishGate.ok) {
    taproTrace_(trace,'PRE_SAVE',{ok:false,reasons:publishGate.reasons});
    const message = '⏸️ ' + symbol + ' | แผนไม่ผ่านการตรวจซ้ำก่อนบันทึก: ' + publishGate.reasons.join(' | ');
    L(message);
    return {success:false, completed:true, skipped:true, status:'PRE_SAVE_REJECTED', alerts:[], message};
  }
  // Refresh news after model latency, before any live alerts/commands are saved.
  const publicationNews = taproNewsCheck_(symbol, true);
  if (!publicationNews.canTrade) {
    const skipped = taproNewsSkipResult_(symbol, publicationNews);
    taproTrace_(trace,'PRE_SAVE_NEWS',skipped.news);
    L(skipped.message);
    return {...skipped,cost:totalCostUsd,runId};
  }
  let aiSentiment = 'N/A', aiRisk = 'N/A', aiTiming = 'N/A';

  let currentPrice = publishGate.metrics.spot;
  if (currentPrice === null) {
    try {
      const latestCandle = entryData[0]?.candles[0];
      if (latestCandle && latestCandle.c) {
        currentPrice = latestCandle.c;
        L(`⚠️ Using fallback price from candle: ${currentPrice}`);
      }
    } catch (e) {
      L(`❌ Cannot get current price for ${symbol}`);
    }
  }

  const entryA = finalAlerts.find(a => a.alertType === 'Entry');
  const slA    = finalAlerts.find(a => a.alertType === 'SL');
  const tp1A   = finalAlerts.find(a => a.alertType === 'TP1');
  finalAlerts = finalAlerts.filter(a=>['Entry','SL','TP1'].includes(a.alertType));
  const selectedCandidate=typeof taproSelectedQuality_==='function'?taproSelectedQuality_(finalPlanSnapshot,finalAlerts,finalQc.metrics.setupAdmission?.mode):null;
  const planReview=taproBuildLevelReview_(finalAlerts,publishGate.metrics,finalLevelAssessments,entryData,selectedCandidate);
  finalAlerts.forEach(a=>{a.planReview=planReview;});
  taproTrace_(trace,'LEVEL_REVIEW',{version:planReview.version,entry:planReview.entry,sl:planReview.sl,tp:planReview.tp,
    structuralQualityVersion:planReview.structuralQualityVersion,planQuality:planReview.planQuality,targetChoice:planReview.targetChoice,stopNoise:planReview.stopNoise});

  const riskDist = Math.abs(entryA.price - slA.price);
  const rr = tp => tp ? (Math.abs(tp.price - entryA.price) / riskDist).toFixed(1) : '-';

  const latestTs  = Math.max(
    ...[...structuralData, ...confirmationData, ...entryData].map(d => d.candles[0].t)
  );
  const latestStr = new Date(latestTs * 1000)
    .toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });

  const displayCurrentPrice = (currentPrice !== null)
    ? formatDecimal(symbol, currentPrice)
    : 'N/A';
  const displayCost = totalCostUsd > 0 ? totalCostUsd.toFixed(4) : '0.0000';

  const finalMsg =
`📈 ${symbol} (${tradeType}) [RunID ${runId}]
🕒 ข้อมูลล่าสุด: ${latestStr}

TypeOrder : ${entryA.type}
Entry     : ${formatDecimal(symbol, entryA.price)}
StopLoss  : ${formatDecimal(symbol, slA.price)}

🎯 Take Profit — เป้าเดียว
TP1   : ${formatDecimal(symbol, tp1A.price)} (RR ${rr(tp1A)}:1)

EntryAssessment: ${planReview.entry.assessment}
StopLossAssessment: ${planReview.sl.assessment}
TakeProfitAssessment: ${planReview.tp.assessment}

Current Price: ${displayCurrentPrice}
ATR-14       : ${formatDecimal(symbol, atr)}

✅ QC ผ่าน ${finalQc.percentage.toFixed(1)} % (เกณฑ์ ≥ ${finalQc.threshold}%)
แผน: ${finalQc.metrics.setupAdmission?.phase==='PENDING_LIMIT'?'Pending Limit — ตั้งรอเข้าโซน; ยังไม่ยืนยันการรับอยู่':'Observed Setup'}
Model: ${usedModel} | Cost $${displayCost}`;

  try {
    finalAlerts.forEach(a => saveAlert(a, username, usedModel));
    const publication = taproLifecyclePublish_(runId, symbol, username, {
      entry:Number(entryA.price),sl:Number(slA.price),tp1:Number(tp1A.price),
      side:normalizeEntrySideFromType(entryA.type),atr:Number(atr),spot:Number(currentPrice),
      spread:Number(getSymbolSpread(symbol))||0,tradeType:tradeType,
      setupMode:finalQc.metrics.setupAdmission?.mode||null,
      entryPhase:finalQc.metrics.setupAdmission?.phase||'OBSERVED_SETUP',
      plannedZone:finalQc.metrics.setupAdmission?.zone||null,
      planReview:planReview,
      guardRevision:14,
      tpShadow:taproShadowPlan_(symbol,username,planReview,publishGate.metrics.structure,entryData,finalPlanSnapshot?.context),
      targetGuard:typeof taproFreezeTargetGuard_==='function'?taproFreezeTargetGuard_():null,
      pendingGuard:typeof taproFreezePendingGuard_==='function'?taproFreezePendingGuard_(finalPlanSnapshot?.context,
        finalQc.metrics.setupAdmission?.mode,normalizeEntrySideFromType(entryA.type),Number(atr),Number(getSymbolSpread(symbol))||0):null,
      newsPendingDeadlineTs:publicationNews.pendingDeadlineTs||null,
      newsPolicy:{version:'NEWS-GUARD-20261020-v1',beforeMinutes:publicationNews.beforeMinutes,
        afterMinutes:publicationNews.afterMinutes,eventId:publicationNews.nextNews?.id||null}
    });
    if(publication?.published===false){
      const skipped=taproNewsSkipResult_(symbol,publication.news);
      taproTrace_(trace,'PUBLICATION_NEWS_REVOKED',skipped.news);L(skipped.message);
      return {...skipped,cost:totalCostUsd,runId};
    }
    taproTrace_(trace,'SAVE',{ok:true,count:finalAlerts.length});
    L(`✅ Saved ${finalAlerts.length} alerts to sheet`);
  } catch (e) {
    L(`❌ Error saving alerts: ${e.message}`);
    taproTrace_(trace,'SAVE',{ok:false,code:'SAVE_FAILED_OR_PARTIAL'});
    return {success:false,status:'SAVE_FAILED_OR_PARTIAL',runId,message:'บันทึกสัญญาณไม่ครบ กรุณาตรวจสอบ Run ID '+runId};
  }

  // Observer-only: บันทึก snapshot หนึ่งแถวต่อ Run ID
  try {
    saveSignalSnapshot({
      runId: runId,
      username: username,
      symbol: symbol,
      tradeType: tradeType,
      model: usedModel,
      alerts: finalAlerts,
      planReview:planReview,
      qcResult: finalQc,
      atr: atr,
      spread: getSymbolSpread(symbol) || 0,
      currentPrice: currentPrice,
      primaryTrend: primaryTrend,
      pullbackReady: pullbackReady,
      createdAt: new Date(Date.now() + TIME_OFFSET_MS)
    });
  } catch (signalLogError) {
    L('⚠️ SignalLog snapshot skipped: ' + signalLogError.message);
  }

  sendToSlack(finalMsg);

  try {
    sendAnalysisToLineOAComplete({
      symbol,
      alerts: finalAlerts,
      qcResult: finalQc,
      model: usedModel,
      cost: displayCost,
      currentPrice: displayCurrentPrice,
      runId,
      username,
      tradeType,
      aiSentiment,
      aiRisk,
      aiTiming
    });
    L(`✅ Sent analysis to Line OA`);
  } catch (e) {
    L(`❌ Error sending to Line OA: ${e.message}`);
  }

  L(`✅ Analysis completed successfully. Total cost: $${displayCost}`);

  return {
    success      : true,
    message      : finalMsg,
    qcResult     : finalQc,
    alerts       : finalAlerts,
    cost         : totalCostUsd,
    currentPrice : currentPrice
  };
}


/**
 * ส่งผลการวิเคราะห์ไป LINE OA – เวอร์ชันปรับดีไซน์ 2025-08-xx
 *  • Bubble 1  : Trading Levels + QC
 *  • Bubble 2  : Market Data + AI Insights
 *  • โทนสี     : Buy = ฟ้า / Sell = แดง
 *
 * @param {Object} analysisData – payload จาก processAnalysisWithDetailedLog()
 */
function sendAnalysisToLineOAComplete(analysisData) {
  /* 🔐 AUTH */
  const props = PropertiesService.getScriptProperties();
  const tokenInfo = getLineAccessTokenForToday();  // ← ใช้ตัวเลือก token ตามวันที่
  const credentials = {
    token:  tokenInfo?.token,
    userId: props.getProperty('LINE_USER_ID')
  };

  if (!credentials.token || !credentials.userId) {
    console.error('🚫 LINE Authentication Failed - Missing Credentials (token/userId)');
    return;
  }

  /* 📊 DATA */
  const {
    symbol, alerts, qcResult, model, cost,
    currentPrice, username, aiSentiment, aiRisk, aiTiming
  } = analysisData || {};

  if (!Array.isArray(alerts) || !alerts.length) {
    console.error('🚫 No Trading Alerts Found');
    return;
  }

  const entryAlert  = alerts.find(a => a.alertType === 'Entry');
  const slAlert     = alerts.find(a => a.alertType === 'SL');
  const tp1Alert    = alerts.find(a => a.alertType === 'TP1');
  if (!entryAlert || !slAlert || !tp1Alert) {
    console.error('LINE Flex skipped: missing Entry / SL / TP1');
    return;
  }

  const tradeDirection = /^buy/i.test(entryAlert.type);
  const theme = tradeDirection
    ? { primary:'#4f46e5', secondary:'#6366f1', accent:'#8b5cf6', light:'#e0e7ff', success:'#10b981' }
    : { primary:'#ef4444', secondary:'#f87171', accent:'#fb7185', light:'#fee2e2', danger:'#dc2626' };

  const directionMeta = {
    icon:  tradeDirection ? '🚀' : '🔻',
    emoji: tradeDirection ? '📈' : '📉',
    label: tradeDirection ? 'LONG POSITION' : 'SHORT POSITION'
  };

  const riskDistance = Math.abs(entryAlert.price - slAlert.price) || 0.00001;
  const getRiskReward = (targetPrice) => {
    if (!targetPrice) return '0.0';
    const reward = Math.abs(targetPrice - entryAlert.price);
    return (reward / riskDistance).toFixed(1);
  };
  const formatPrice = (price) => formatDecimal(symbol, price);

  /* 🎭 BUBBLE #1 */
  const tradingCommandCenter = {
    type: 'bubble',
    size: 'giga',
    header: {
      type: 'box',
      layout: 'vertical',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            {
              type: 'box',
              layout: 'vertical',
              contents: [
                { type: 'text', text: '🤖', size: 'xxl', align: 'center' },
                { type: 'text', text: 'AI POWERED', size: 'xs', color: '#fbbf24', align: 'center', weight: 'bold' }
              ],
              flex: 1
            },
            {
              type: 'box',
              layout: 'vertical',
              contents: [
                { type: 'text', text: 'TRADING SIGNAL', size: 'lg', color: '#ffffff', weight: 'bold' },
                { type: 'text', text: directionMeta.label, size: 'sm', color: theme.light, margin: 'xs' }
              ],
              flex: 3,
              justifyContent: 'center'
            }
          ]
        },
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: directionMeta.icon, size: 'xl' },
            { type: 'text', text: symbol, size: 'xxl', color: '#ffffff', weight: 'bold', margin: 'sm', flex: 0, wrap: false },
            { type: 'text', text: directionMeta.emoji, size: 'xl' }
          ],
          justifyContent: 'center',
          alignItems: 'center',
          margin: 'lg'
        }
      ],
      backgroundColor: theme.primary,
      paddingAll: '24px'
    },
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '20px',
      spacing: 'md',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          contents: [
            { type: 'text', text: '🎯 EXECUTION ZONE', size: 'md', weight: 'bold', color: theme.primary, margin: 'none' },
            {
              type: 'box',
              layout: 'horizontal',
              contents: [
                {
                  type: 'box',
                  layout: 'vertical',
                  contents: [
                    {
                      type: 'box',
                      layout: 'horizontal',
                      contents: [
                        { type: 'text', text: '🎯', size: 'sm' },
                        { type: 'text', text: 'ENTRY', size: 'xs', color: '#6b7280', weight: 'bold', margin: 'sm' }
                      ]
                    },
                    { type: 'text', text: formatPrice(entryAlert.price), size: 'lg', color: theme.primary, weight: 'bold', margin: 'xs' },
                    { type: 'text', text: `Current: ${currentPrice}`, size: 'xxs', color: '#9ca3af', margin: 'xs' }
                  ],
                  backgroundColor: '#ffffff',
                  cornerRadius: '16px',
                  paddingAll: '16px',
                  borderWidth: '1px',
                  borderColor: '#f3f4f6',
                  flex: 1
                },
                {
                  type: 'box',
                  layout: 'vertical',
                  contents: [
                    {
                      type: 'box',
                      layout: 'horizontal',
                      contents: [
                        { type: 'text', text: '🛡️', size: 'sm' },
                        { type: 'text', text: 'SL', size: 'xs', color: '#6b7280', weight: 'bold', margin: 'sm' }
                      ]
                    },
                    { type: 'text', text: formatPrice(slAlert.price), size: 'lg', color: '#dc2626', weight: 'bold', margin: 'xs' },
                    { type: 'text', text: `Risk: ${riskDistance.toFixed(4)}`, size: 'xxs', color: '#9ca3af', margin: 'xs' }
                  ],
                  backgroundColor: '#ffffff',
                  cornerRadius: '16px',
                  paddingAll: '16px',
                  borderWidth: '1px',
                  borderColor: '#f3f4f6',
                  flex: 1,
                  margin: 'sm'
                }
              ]
            }
          ]
        },
        {
          type: 'box',
          layout: 'vertical',
          contents: [
            {
              type: 'box',
              layout: 'horizontal',
              contents: [
                { type: 'text', text: '💎', size: 'md' },
                { type: 'text', text: 'PROFIT MATRIX', size: 'md', weight: 'bold', color: '#059669', margin: 'sm' }
              ]
            },
            {
              type: 'box',
              layout: 'vertical',
              contents: [
                ...(tp1Alert ? [{
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    {
                      type: 'box',
                      layout: 'vertical',
                      contents: [{ type: 'text', text: 'TP', size: 'xs', color: '#059669', weight: 'bold', align: 'center' }],
                      backgroundColor: '#dcfce7',
                      cornerRadius: '12px',
                      paddingAll: '6px',
                      margin: 'xs'
                    },
                    {
                      type: 'box',
                      layout: 'vertical',
                      contents: [
                        { type: 'text', text: formatPrice(tp1Alert.price), size: 'md', weight: 'bold', color: '#1f2937' },
                        { type: 'text', text: `R:R ${getRiskReward(tp1Alert.price)}:1`, size: 'xs', color: '#059669', weight: 'bold' }
                      ],
                      flex: 1,
                      justifyContent: 'center',
                      paddingStart: '12px'
                    }
                  ],
                  backgroundColor: '#f9fafb',
                  cornerRadius: '12px',
                  paddingAll: '8px',
                  margin: 'xs'
                }] : []),
              ]
            }
          ]
        },
        ...(qcResult ? [{
          type: 'box',
          layout: 'vertical',
          contents: [
            { type: 'text', text: '✨ QUALITY ASSURANCE', size: 'md', weight: 'bold', color: '#7c3aed' },
            {
              type: 'box',
              layout: 'vertical',
              contents: [
                {
                  type: 'box',
                  layout: 'vertical',
                  contents: [
                    { type: 'text', text: `Score: ${qcResult.score}/${qcResult.maxScore}`, size: 'xs', color: '#6b7280', margin: 'sm' },
                    {
                      type: 'box',
                      layout: 'vertical',
                      contents: [{ type: 'box', layout: 'vertical', contents: [], backgroundColor: theme.primary, height: '4px', cornerRadius: '2px' }],
                      backgroundColor: '#e5e7eb',
                      height: '4px',
                      cornerRadius: '2px',
                      paddingEnd: `${100 - qcResult.percentage}%`
                    },
                    { type: 'text', text: `${qcResult.percentage}%`, size: 'xs', color: theme.primary, weight: 'bold', align: 'end', margin: 'xs' }
                  ]
                },
                {
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    {
                      type: 'box',
                      layout: 'vertical',
                      contents: [{ type: 'text', text: `${qcResult.percentage}%`, size: 'xs', color: '#7c3aed', weight: 'bold', align: 'center' }],
                      backgroundColor: '#f3e8ff',
                      cornerRadius: '12px',
                      paddingAll: '6px',
                      margin: 'xs'
                    },
                    {
                      type: 'box',
                      layout: 'vertical',
                      contents: [{ type: 'text', text: `Pass: ${qcResult.threshold}%`, size: 'xs', color: '#059669', weight: 'bold', align: 'center' }],
                      backgroundColor: '#dcfce7',
                      cornerRadius: '12px',
                      paddingAll: '6px',
                      margin: 'xs'
                    }
                  ],
                  justifyContent: 'center',
                  margin: 'sm'
                }
              ],
              backgroundColor: '#faf5ff',
              cornerRadius: '16px',
              paddingAll: '16px',
              margin: 'sm'
            }
          ]
        }] : [])
      ]
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      contents: [
        { type: 'text', text: `👤 ${username}`, size: 'xs', color: '#6b7280', flex: 2 },
        { type: 'text', text: `🤖 ${String(model || '').split('/').pop()}`, size: 'xs', color: '#7c3aed', flex: 2, align: 'center' },
        { type: 'text', text: `💰 $${(+cost).toFixed(4)}`, size: 'xs', color: '#059669', flex: 2, align: 'end' }
      ],
      backgroundColor: '#f8fafc',
      paddingAll: '12px'
    }
  };

  const deploymentPayload = {
    to: credentials.userId,
    messages: [{
      type: 'flex',
      altText: `🤖 AI Trading Signal: ${symbol} ${directionMeta.label}`,
      contents: tradingCommandCenter
    }]
  };

  try {
    const response = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${credentials.token}` },
      payload: JSON.stringify(deploymentPayload),
      muteHttpExceptions: true
    });

    const statusCode = response.getResponseCode();
    const responseText = response.getContentText();
    console.log(`🚀 LINE sent via ${tokenInfo.key} (day ${tokenInfo.day}) | Status: ${statusCode}`);
    if (statusCode !== 200) {
      console.log(`❌ Response: ${responseText}`);
    } else {
      console.log('✅ Message sent successfully!');
    }
  } catch (error) {
    console.error(`💥 Deployment Error: ${error.message}`);
  }
}

/**
 * แปลสถานะเป็นภาษาไทย (ปลอดภัย)
 */
function getThaiTrend(trend) {
  const map = {
    'UPTREND': 'ขาขึ้น 📈',
    'DOWNTREND': 'ขาลง 📉', 
    'SIDEWAYS': 'เคลื่อนไหวในช่วง ↔️',
    'UNCLEAR': 'ไม่ชัดเจน ❓'
  };
  return map[trend] || 'ไม่ชัดเจน ❓';
}

function getThaiVolatility(volatility) {
  const map = {
    'HIGH': 'สูง 🔥',
    'NORMAL': 'ปกติ ⚡',
    'LOW': 'ต่ำ 😴'
  };
  return map[volatility] || 'ปกติ ⚡';
}

function getThaiStrength(strength) {
  const map = {
    'STRONG': 'แข็งแกร่ง 💪',
    'WEAK': 'อ่อนแอ 😴',
    'NORMAL': 'ปกติ ⚖️'
  };
  return map[strength] || 'ปกติ ⚖️';
}

/* =========================================================
 * (1) SECTION WEIGHTS – ตั้งน้ำหนักไว้ตรงนี้
 * =======================================================*/
const SECTION_WEIGHTS = { alertStructure:18, price:22, atr:20, structure:20, indicator:20 };

/* =====================[ QC CONFIG ]===================== */
const QC_WEIGHTS = {
  daytrade : { atr:20, rr:25, direction:20, structure:20, indicator:10, tpm:5 },
  swingtrade: { atr:18, rr:22, direction:18, structure:28, indicator:9,  tpm:5 },
  scalping : { atr:22, rr:22, direction:26, structure:15, indicator:10, tpm:5 }
};

function getPriceEps(symbol){
  const fmt = formatDecimal(symbol, 1);
  const dec = (String(fmt).split('.')[1] || '').length || 2;
  return 1 / Math.pow(10, dec);
}

function rrTargetsByRegime(atrPct){
  if (atrPct > 0.80) return [1.2, 1.6, 2.0];
  if (atrPct < 0.20) return [0.8, 1.1, 1.4];
  return [1.0, 1.3, 1.7];
}

function dynamicQcThreshold(base, atrPct){
  let t = Number(base || QC_PASS_MIN);
  if (atrPct > 0.80) t += 5;
  if (atrPct < 0.20) t -= 5;
  return Math.max(55, Math.min(80, t));
}

function hardFailChecks(entry, sl, tp1, tp2, tp3, tpMost, isBuy, spot, eps, atr, symbol){
  const reasons = [];

  const slOk = isBuy ? sl < entry : sl > entry;
  if (!slOk) reasons.push('SL: อยู่ฝั่งเดียวกับฝั่งทำกำไร');

  const seqOk = isBuy ? (tp1 < tp2 && tp2 < tp3) : (tp1 > tp2 && tp2 > tp3);
  if (!seqOk) reasons.push('TP: ลำดับ TP1-TP2-TP3 ไม่ถูกต้อง');

  const tps = [tp1, tp2, tp3];
  if (!tps.some(v => Math.abs(v - tpMost) <= eps))
    reasons.push('TPMost: ต้องตรงกับหนึ่งใน TP1-TP3');

  try {
    const c5 = (typeof getLatest5mCandle === 'function') ? getLatest5mCandle(symbol) : null;
    const guard = Math.max(getSymbolSpread(symbol)*2, (atr || 0)*0.03);
    const hi = c5?.h ?? spot, lo = c5?.l ?? spot;

    const entryOk = isBuy ? entry < (lo - guard) : entry > (hi + guard);
    if (!entryOk) reasons.push('Entry: วางผิดฝั่งหรือใกล้ช่วงราคา 5m เกินไป');
  } catch(e){}

  return { ok: reasons.length === 0, reasons };
}

function calculateMarketVolatility(candles) {
  if (!candles || candles.length < 10) return 0.5;
  
  const recent = candles.slice(0, 20);
  const ranges = recent.map(c => (c.h - c.l) / c.c);
  const avgRange = ranges.reduce((sum, r) => sum + r, 0) / ranges.length;
  
  // Normalize ให้อยู่ในช่วง 0-1
  return Math.min(1, Math.max(0, avgRange * 100));
}

/**
 * ปรับรูปแบบ Symbol เมื่อรับค่าจาก Slack
 * ถ้า Symbol ไม่มีเครื่องหมาย "/" จะตรวจสอบและแทรก "/" ให้ถูกต้อง
 * โดยจะตรวจสอบจากรายการ QUOTE_CURRENCIES ที่กำหนดไว้
 */
function formatInputSymbol(rawSym){
  let sym = rawSym.trim().toUpperCase().replace(/\s+/g, '');

  // ----- Override: CLUSD -----
  if (CUSTOM_SYMBOLS.includes(sym) || CUSTOM_SYMBOLS.includes(sym.replace('/', ''))){
    return 'CLUSD';                 // ส่งกลับแบบไม่ใส่ "/"
  }

  /* โค้ดเดิมด้านล่างไม่ต้องแก้ */
  if (sym.indexOf('/') === -1 && sym.length === 6){
    sym = sym.slice(0,3) + '/' + sym.slice(3);   // ใส่ "/" ให้อัตโนมัติ
  }
  return sym;
}

/**
 * doPost สำหรับรับคำสั่งจาก Slack Slash Command
 * รองรับคำสั่ง:
 *   - /autotrade  -> สร้าง trigger เพื่อเรียก autoAnalyzeSymbols() หลังจาก 2 วินาที
 *   - /Analyze <Symbol> -> เก็บคำขอวิเคราะห์ลง queue แล้วสร้าง trigger เพื่อเรียก triggeredAnalyze() หลังจาก 2 วินาที
 */
function doPost(e) {
  if(e&&e.parameter&&e.parameter.tapro_native==='1')return taproNativeApi_(e);
  try {
    // รับพารามิเตอร์จาก Slack (application/x-www-form-urlencoded)
    var command = e.parameter.command;
    var text = e.parameter.text; // สำหรับ /Analyze ควรมี Symbol
    var userName = e.parameter.user_name || "Unknown";
    
    // แจ้งเตือนว่าได้รับคำสั่งแล้ว
    sendToSlack("DEBUG: Received command: " + command + " | Text: " + text + " | From: " + userName);

    if (command === "/autotrade") {
      // สำหรับ /autotrade สร้าง trigger ให้เรียก autoAnalyzeSymbols() หลังจาก 2 วินาที
      ScriptApp.newTrigger("autoAnalyzeSymbols")
        .timeBased()
        .after(2000)  // หน่วงเวลา 2000 ms = 2 วินาที
        .create();
      
      sendToSlack("DEBUG: Trigger scheduled for autoAnalyzeSymbols() in 2 seconds.");

      var response = {
        response_type: "in_channel",
        text: "🔄 Auto analyze trade process has been scheduled and will run shortly."
      };
      return ContentService.createTextOutput(JSON.stringify(response))
                            .setMimeType(ContentService.MimeType.JSON);

    } else if (command === "/analyze") {
      if (!text || text.trim() === "") {
        var errorResponse = {
          response_type: "ephemeral",
          text: "⚠️ กรุณาระบุสัญลักษณ์ด้วย (เช่น /analyze XAUUSD หรือ /analyze XAU/USD)."
        };
        sendToSlack("DEBUG: /analyze command received with empty text.");
        return ContentService.createTextOutput(JSON.stringify(errorResponse))
                              .setMimeType(ContentService.MimeType.JSON);
      }
      // ปรับรูปแบบ Symbol หากไม่มีเครื่องหมาย "/"
      var symbol = formatInputSymbol(text);
      var tradeType = "daytrade";  // ใช้ tradeType ตามที่ต้องการ

      // เก็บคำขอวิเคราะห์ลง queue (ใช้ PropertiesService)
      var props = PropertiesService.getScriptProperties();
      var pendingAnalysis = props.getProperty("pendingAnalysis");
      var pending = pendingAnalysis ? JSON.parse(pendingAnalysis) : [];
      
      pending.push({
        symbol: symbol,
        tradeType: tradeType,
        userName: userName,
        requestTime: new Date().toISOString()
      });
      props.setProperty("pendingAnalysis", JSON.stringify(pending));
      
      sendToSlack("DEBUG: /Analyze command queued for symbol: " + symbol + " | Total pending: " + pending.length);
      
      // สร้าง trigger ให้เรียก triggeredAnalyze() หลังจาก 2 วินาที
      ScriptApp.newTrigger("triggeredAnalyze")
        .timeBased()
        .after(2000)
        .create();
      
      var response = {
        response_type: "in_channel",
        text: "🔄 Analysis request for " + symbol + " has been scheduled and will run shortly."
      };
      return ContentService.createTextOutput(JSON.stringify(response))
                            .setMimeType(ContentService.MimeType.JSON);
    } else {
      var unknownResponse = {
        response_type: "ephemeral",
        text: "⚠️ คำสั่งไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง."
      };
      sendToSlack("DEBUG: Unknown command received: " + command);
      return ContentService.createTextOutput(JSON.stringify(unknownResponse))
                            .setMimeType(ContentService.MimeType.JSON);
    }
  } catch (error) {
    Logger.log("doPost Error: " + error.message);
    sendToSlack("ERROR in doPost: " + error.message);
    var errorResp = {
      response_type: "ephemeral",
      text: "⚠️ เกิดข้อผิดพลาด: " + error.message
    };
    return ContentService.createTextOutput(JSON.stringify(errorResp))
                          .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * ฟังก์ชัน triggeredAnalyze() จะถูกเรียกโดย Trigger
 * โดยจะดึงคำขอวิเคราะห์ที่เก็บไว้ใน "pendingAnalysis" แล้วเรียก processAnalysis() ทีละรายการ
 */
function triggeredAnalyze() {
  sendToSlack("DEBUG: triggeredAnalyze() started.");
  var props = PropertiesService.getScriptProperties();
  var pendingAnalysis = props.getProperty("pendingAnalysis");
  if (!pendingAnalysis) {
    sendToSlack("DEBUG: No pending analysis found.");
    return;
  }
  var pending = JSON.parse(pendingAnalysis);
  // แจ้งเตือนว่ามีคำขอวิเคราะห์กี่รายการ
  sendToSlack("DEBUG: Found " + pending.length + " pending analysis request(s).");
  
  // ล้างค่า pendingAnalysis ทันที
  props.deleteProperty("pendingAnalysis");
  
  // ประมวลผลคำขอทีละรายการ
  pending.forEach(function(request) {
    sendToSlack("DEBUG: Processing analysis for symbol: " + request.symbol + " | User: " + request.userName);
    var result = processAnalysisWithDetailedLog(request.tradeType, request.symbol, request.userName);
    sendToSlack("DEBUG: Analysis completed for " + request.symbol + " | Result: " + result.message);
  });
  
  // ลบ Trigger ของ triggeredAnalyze() เพื่อไม่ให้ค้าง trigger ซ้ำ
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(trigger) {
    if (trigger.getHandlerFunction() === "triggeredAnalyze") {
      ScriptApp.deleteTrigger(trigger);
      sendToSlack("DEBUG: Deleted triggeredAnalyze() trigger.");
    }
  });
}
/************************************************************
 * Get User Data
 ************************************************************/
function getUserDataByUsername(username) {
  if (!username) return null;
  const sheet = getUsersSheet(); 
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const rowUsername = row[0];
    const status = row[3];

    if (rowUsername && rowUsername.toLowerCase() === username.toLowerCase()) {
      if (status === "Approved") {
        return { username: rowUsername };
      } else {
        Logger.log(`User ${username} ยังไม่ได้รับการอนุมัติ.`);
        return null;
      }
    }
  }
  Logger.log(`ไม่พบข้อมูลของ User ${username}`);
  return null;
}

/************************************************************
 * Get Current Price
 ************************************************************/
function getCurrentPrice(symbol) {
  if(typeof taproMt5Enabled_==='function' && taproMt5Enabled_(symbol)) {
    try{return Number(taproMt5Quote_().bid);}catch(error){Logger.log('MARKET_DATA_WAIT '+error.message);return null;}
  }
  return taproFmpCurrentPrice_(symbol);
}

function taproFmpCurrentPrice_(symbol) {
  if (!symbol) return null;
  
  try {
    // ลองดึงจาก FMP ก่อน
    const fmpSymbol = symbol.replace('/', '');
    const url = `https://financialmodelingprep.com/api/v3/quote/${fmpSymbol}?apikey=${FMP_CANDLE}`;
    
    const response = UrlFetchApp.fetch(url, { 
      method: 'get', 
      muteHttpExceptions: true,
      timeout: 10000 // เพิ่ม timeout
    });
    
    if (response.getResponseCode() === 200) {
      const data = JSON.parse(response.getContentText());
      if (data && data.length > 0 && data[0].price) {
        const price = parseFloat(data[0].price);
        if (!isNaN(price) && price > 0) {
          Logger.log(`✅ getCurrentPrice(${symbol}): ${price}`);
          return price;
        }
      }
    }
    
    // ถ้า FMP ไม่ได้ ลองดึงจาก candle ล่าสุด
    Logger.log(`⚠️ FMP failed for ${symbol}, trying candle data...`);
    const candleData = getForexData(symbol, '1m');
    if (candleData && candleData.close) {
      const price = parseFloat(candleData.close);
      if (!isNaN(price) && price > 0) {
        Logger.log(`✅ getCurrentPrice(${symbol}) from candle: ${price}`);
        return price;
      }
    }
    
    Logger.log(`❌ getCurrentPrice(${symbol}): No valid price found`);
    return null;
    
  } catch (error) {
    Logger.log(`❌ getCurrentPrice(${symbol}) error: ${error.message}`);
    return null;
  }
}

/* -- ฟังก์ชันใหม่ (เพิ่มเข้าไป) ----------- */
function getCurrentPrices(){
  if(typeof taproMt5Enabled_==='function' && taproMt5Enabled_('XAUUSD'))return taproMt5DashboardPrices_();
  const symbols = PRICE_SYMBOLS.join(',');                        // XAUUSD,BTCUSD,...
  const url     = `https://financialmodelingprep.com/api/v3/quote/${symbols}?apikey=${FMP_CANDLE}`;

  try{
    const res  = UrlFetchApp.fetch(url,{muteHttpExceptions:true});
    const list = JSON.parse(res.getContentText());                // ได้เป็น array
    const out  = {};                                              // object ผลลัพธ์

    list.forEach(item => out[item.symbol] = +item.price);         // {XAUUSD:2334.4,...}
    return out;                                                   // ส่งกลับไปฝั่ง HTML
  }catch(e){
    console.error('Error multi price:',e);
    return {error:true,message:e.toString()};
  }
}
/************************************************************
 * doGet (serve HTML) 
 ************************************************************/
function doGet(e) {

  if(e?.parameter?.mode==="execution_health")return taproExecutionHealth_(e.parameter);
  if(e&&e.parameter&&e.parameter.tapro_native==='1')return taproNativeJson_({ok:true,service:'TAPro Native Push',version:'3.3.0',ready:!!PropertiesService.getScriptProperties().getProperty(taproNativeProperty_('STARTED'))});
  const startTime = new Date().getTime();
  try {
    if (e && e.parameter && e.parameter.mode === 'ea_pull') {
      return taproEaPull_(e.parameter);
    }
    if (e.parameter.action === 'approve' && e.parameter.username) {
      const username = e.parameter.username;
      const result = approveUser(username);
      if (result.success) {
        return HtmlService.createHtmlOutput(`
          <html>
            <head><title>การอนุมัติผู้ใช้</title></head>
            <body style="font-family: Arial, sans-serif; background-color: #f8fafc; color: #2c3e50; text-align: center; padding: 50px;">
              <h2>${result.message}</h2>
              <p>คุณสามารถกลับไปที่หน้าเว็บได้ <a href="${getWebAppUrl()}">ที่นี่</a>.</p>
            </body>
          </html>
        `);
      } else {
        return HtmlService.createHtmlOutput(`
          <html>
            <head><title>การอนุมัติผู้ใช้</title></head>
            <body style="font-family: Arial, sans-serif; background-color: #f8fafc; color: #2c3e50; text-align: center; padding: 50px;">
              <h2>${result.message}</h2>
              <p>กรุณาติดต่อ Admin หากมีปัญหา.</p>
            </body>
          </html>
        `);
      }
    }

    var template = HtmlService.createTemplateFromFile('index');
    return template.evaluate()
      .setTitle('Chart2Plan · วิเคราะห์กราฟ วางแผนเทรดด้วย AI')
      .setFaviconUrl('https://basssg.github.io/AlphaSense-Analysis-Webapp/assets/brand/chart2plan-favicon-32-v1.png')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .setSandboxMode(HtmlService.SandboxMode.IFRAME)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
  } catch (error) {
    Logger.log(`Error in doGet: ${error.message}`);
    return HtmlService.createHtmlOutput(`Error: ${error.message}`);
  } finally {
    const endTime = new Date().getTime();
    const durationSeconds = (endTime - startTime) / 1000;
    Logger.log(`doGet ใช้เวลา: ${durationSeconds} วินาที`);

  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Verify Google ID Token (optionally used)
 */
function verifyGoogleToken(idToken) {
  if (!idToken) {
    return { success: false, message: 'ID Token ไม่ถูกต้อง.' };
  }

  try {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`;
    const response = UrlFetchApp.fetch(url);
    const data = JSON.parse(response.getContentText());
    return { success: true, email: data.email };
  } catch (error) {
    console.error('Error verifying Google Token:', error);
    return { success: false, message: 'การยืนยัน Token ล้มเหลว.' };
  }
}

function verifyGoogleTokenClient(idToken) {
  return verifyGoogleToken(idToken);
}

/**
 * ดึงแท่งเทียน 5 นาทีล่าสุดสำหรับสัญลักษณ์ที่กำหนด
 */
function getLatest5mCandle(symbol) {
  const data = getForexData(symbol, '5m');
  if (data && data.candles && data.candles.length > 0) {
    return data.candles[0]; 
  }
  return null;
}

/************************************************************
 * STAT Functions
 ************************************************************/
function getStatSheet() {
  const sheetName = "Stat";
  const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    const headers = ["Timestamp","Username","Type","Symbol","Alert Type","Target Price","Condition","Status","Message"];
    sheet.appendRow(headers);
    Logger.log(`สร้างชีท "${sheetName}" พร้อมหัวข้อคอลัมน์เรียบร้อยแล้ว`);
  }
  return sheet;
}

function logStat(username, type, symbol,
                 alertType, targetPrice,
                 condition, status, message) {
  try {
    const sheet = getStatSheet();
    const timestamp = new Date(Date.now() + TIME_OFFSET_MS);   // –11 h

    sheet.appendRow([
      timestamp,     // A  Timestamp (UTC-11h)
      username,      // B
      type,          // C
      symbol,        // D
      alertType,     // E
      targetPrice,   // F
      condition,     // G
      status,        // H
      message        // I
    ]);

    Logger.log(
      `บันทึกสถิติ: ${username}, ${type}, ${symbol}, ${alertType}, ${targetPrice}, ${condition}, ${status} | ` +
      `เวลา: ${timestamp.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}`
    );

    const lastRow = sheet.getLastRow();
    let bgColor = '#FFFFFF';

    if (status === 'Cancelled') {
      bgColor = '#808080';
    } else {
      switch (alertType) {
        case 'SL':     bgColor = '#FF0000'; break;
        case 'TP1':
        case 'TP2':
        case 'TP3':    bgColor = '#90EE90'; break;
        case 'TPMost': bgColor = '#ADD8E6'; break;
      }
    }

    sheet.getRange(lastRow, 1, 1, sheet.getLastColumn()).setBackground(bgColor);
    Logger.log(`ตั้งค่าสีพื้นหลังของแถวล่าสุด (${lastRow}) เป็น ${bgColor}`);

  } catch (error) {
    Logger.log(`Error in logStat: ${error.message}`);
  }
}

function getTriggerDurationSheet() {
  // Disabled: คืน null เพื่อคง compatibility กับโค้ดเดิม
  return null;
}

function isGeminiDirectModel(modelId) {
  return /^gemini-/i.test(String(modelId || '').trim());
}

function getGeminiReasoningEffort(modelId) {
  const m = String(modelId || '').toLowerCase();

  // ปรับได้ตามสไตล์ใช้งาน
  if (m.includes('flash-lite')) return 'low';
  if (m.includes('flash')) return 'low';
  if (m.includes('pro')) return 'medium';

  return null;
}

function buildGeminiChatPayloadExtras(modelId) {
  const extras = {};
  const reasoningEffort = getGeminiReasoningEffort(modelId);

  // ใช้ reasoning_effort อย่างเดียว
  // อย่าใส่ extra_body.google.thinking_config พร้อมกัน
  if (reasoningEffort) {
    extras.reasoning_effort = reasoningEffort;
  }

  return extras;
}

function getDeleteIndices(userName) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var operations = [];
  
  var taSheet = ss.getSheetByName("TAProAlerts");
  var taData = taSheet.getDataRange().getValues();
  var taRows = [];
  for (var i = 2; i <= taData.length; i++) {
    if (taData[i - 1][9] == userName) {
      taRows.push(i);
    }
  }
  taRows.sort(function(a, b){ return b - a; });
  taRows.forEach(function(rowNum) {
    operations.push({ sheet: "TAProAlerts", row: rowNum });
  });
  
  var statSheet = ss.getSheetByName("Stat");
  var statData = statSheet.getDataRange().getValues();
  var statRows = [];
  for (var i = 2; i <= statData.length; i++) {
    if (statData[i - 1][1] == userName) {
      statRows.push(i);
    }
  }
  statRows.sort(function(a, b){ return b - a; });
  statRows.forEach(function(rowNum) {
    operations.push({ sheet: "Stat", row: rowNum });
  });
  
  return {
    total: operations.length,
    operations: operations,
    counts: {
      TAProAlerts: taRows.length,
      Stat: statRows.length
    }
  };
}

function deleteRow(sheetName, rowNumber) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(sheetName);
  
  if (sheet.getLastRow() >= rowNumber) {
    if(sheetName==='TAProAlerts'&&rowNumber>1&&typeof taproCommandCancelRows_==='function'){
      const rows=sheet.getDataRange().getValues(),row=rows[rowNumber-1];
      if(row?.[7])taproCommandCancelRows_(rows,row[7],row[2],row[9],'ADMIN_DELETED_ALERT');
    }
    sheet.deleteRow(rowNumber);
    if(sheetName==='TAProAlerts'&&typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();
    return "ลบแถว " + rowNumber + " ใน " + sheetName + " เรียบร้อยแล้ว";
  } else {
    return "ไม่พบแถว " + rowNumber + " ใน " + sheetName;
  }
}

function getResetDate(dateObj) {
  if (dateObj.getHours() < 14) {
    dateObj.setDate(dateObj.getDate() - 1);
  }
  return Utilities.formatDate(dateObj, 'Asia/Bangkok', 'EEE MMM dd yyyy');
}

function isWithinOperationalHours() {
  const now = new Date();
  const day = now.getDay(); 
  const hours = now.getHours();
  const minutes = now.getMinutes();

  Logger.log('ตรวจสอบช่วงเวลาปัจจุบัน: วัน ' + day + ', เวลา ' + hours + ':' + (minutes < 10 ? '0' + minutes : minutes));
  const currentTimeInMinutes = hours * 60 + minutes;

  if (day < 1 || day > 6) {
    return false;
  }
  if (day === 1) {
    if (currentTimeInMinutes < 540) {
      return false;
    }
  }
  if (day === 6) {
    if (currentTimeInMinutes >= 90) {
      return false;
    }
  }
  return true;
}

/*****************************************************************
 * 2)  เพิ่มฟังก์ชันยกเลิก Alert ทั้งหมด (วางต่อท้ายไฟล์ หรือเหนือ masterScheduler)
 *****************************************************************/
function cancelAllOpenAlerts() {
  const alerts = getAlerts();
  alerts.forEach(a => {
    if (['Active', 'Pending', 'Review'].includes(a.status)) {
      cancelAllAlerts(a.runId, a.symbol);              // ฟังก์ชันเดิมในไฟล์
    }
  });
  Logger.log('✅ ยกเลิก Alert ที่ยังเปิดค้างทั้งหมดแล้ว');
}

//////////////////////////////////////////////////////






/**
 * สร้างหรืออัปเดตชีท Orders โดยดึงข้อมูลจาก TAProAlerts
 * โดยจะจัดกลุ่มตาม Run ID (คอลัมน์ H) และคำนวณ Overall Status ตามเงื่อนไข:
 *
 *  - “SL” : ถ้ามี Triggered Entry และ Triggered SL
 *  - “TP1”: ถ้ามี Triggered Entry + TP1 + SL
 *  - “TP2”: ถ้ามี Triggered Entry + TP1 + TP2 + SL
 *  - “TP3”: ถ้ามี Triggered Entry + TP1 + TP2 + TP3 + SL
 *  - “TPMost”: ถ้ามี Triggered Entry + TPMost + SL
 *  - “ตกรถ”: ถ้าในกลุ่มมี Triggered TPMost อันเดียวและแถวอื่นๆทั้งหมดเป็น Cancelled
 *
 * **หมายเหตุ:** จะนับ Order เฉพาะเมื่อในกลุ่ม (Run ID นั้น) ไม่มีแถวใดในคอลัมน์ G ที่มีค่า "Active"
 *
 * ผลลัพธ์ใน Orders Sheet จะมีคอลัมน์ดังนี้:
 * A: Symbol (จากคอลัมน์ C ของ TAProAlerts)
 * B: Overall Status (ผลสรุปตามเงื่อนไขที่กำหนด)
 * C: Run ID (จากคอลัมน์ H ของ TAProAlerts)
 * D: Alert Types (แสดงรายการ Triggered alert type แบบ concatenated)
 * E: CreatedAt (ดึงวันที่เก่าสุดจากคอลัมน์ K ของ TAProAlerts)
 */
function createOrdersSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const alertsSheet = ss.getSheetByName("TAProAlerts");
  if (!alertsSheet) {
    Logger.log("ไม่พบชีท TAProAlerts");
    return;
  }
  // ดึงข้อมูลทั้งหมด
  const allData = alertsSheet.getDataRange().getValues();
  if (allData.length < 2) {
    Logger.log("ไม่มีข้อมูลใน TAProAlerts");
    return;
  }
  // สมมุติว่า Header ของ TAProAlerts คือ:
  // A=ID, B=Type, C=Symbol, D=TargetPrice, E=Message, F=Condition, G=Status, H=RunID, I=Alert Type, J=Username, K=CreatedAt
  
  // สร้างหรือเคลียร์ชีท Orders
  let ordersSheet = ss.getSheetByName("Orders");
  if (!ordersSheet) {
    ordersSheet = ss.insertSheet("Orders");
  } else {
    ordersSheet.clear();
  }
  // เขียน header ใน Orders Sheet
  ordersSheet.appendRow(["Symbol", "Overall Status", "Run ID", "Alert Types", "CreatedAt"]);
  
  // สร้าง object สำหรับจัดกลุ่มข้อมูลตาม Run ID
  const groups = {};
  // เริ่มตั้งแต่แถวที่ 2 (index=1)
  for (let i = 1; i < allData.length; i++) {
    const row = allData[i];
    const runId = String(row[7]).trim(); // คอลัมน์ H
    if (!runId) continue;
    if (!groups[runId]) {
      groups[runId] = [];
    }
    groups[runId].push({
      symbol: row[2],          // คอลัมน์ C
      status: row[6],          // คอลัมน์ G
      alertType: row[8],       // คอลัมน์ I
      createdAt: row[10]       // คอลัมน์ K
    });
  }
  
  // ฟังก์ชันช่วยคำนวณ Overall Status จากกลุ่ม rows
  function calcOverallStatus(rowsGroup) {
    if(rowsGroup.some(r=>String(r.status).toLowerCase()==='closed'))return 'CLOSED_UNRESOLVED';
    // ดึงรายการ alertType ของแต่ละ row ที่มี status === "Triggered"
    const triggered = rowsGroup.filter(r => String(r.status).toLowerCase() === "triggered");
    const cancelled = rowsGroup.filter(r => String(r.status).toLowerCase() === "cancelled");
    const tTypes = triggered.map(r => r.alertType);
    
    // เงื่อนไข "ตกรถ": ถ้ามีแถวที่ Triggered เป็น TPMost เพียงอันเดียว
    // และแถวอื่นๆในกลุ่มเป็น Cancelled (หรือไม่มี Triggered อื่นๆ)
    if (tTypes.length === 1 && tTypes[0] === "TPMost") {
      if (cancelled.length === (rowsGroup.length - 1)) {
        return "ตกรถ";
      }
    }
    // ตรวจสอบว่ามี Triggered Entry และ SL อยู่ด้วย
    const hasEntry = tTypes.indexOf("Entry") > -1;
    const hasSL = tTypes.indexOf("SL") > -1;
    if (!(hasEntry && hasSL)) {
      return tTypes.join(",");
    }
    // ลำดับความสำคัญในการสรุป:
    if (tTypes.indexOf("TP3") > -1) {
      return "TP3";
    } else if (tTypes.indexOf("TP2") > -1) {
      return "TP2";
    } else if (tTypes.indexOf("TP1") > -1) {
      return "TP1";
    } else if (tTypes.indexOf("TPMost") > -1) {
      return "TPMost";
    } else {
      return "SL";
    }
  }
  
  // สำหรับแต่ละกลุ่ม (Run ID) คำนวณข้อมูล Order
  for (let runId in groups) {
    const groupRows = groups[runId];
    
    // ข้ามกลุ่มที่มีแถวใดในคอลัมน์ G ที่มีค่า "Active"
    const hasActive = groupRows.some(r => ['active','review'].includes(String(r.status).toLowerCase()));
    if (hasActive) {
      continue;
    }
    
    // **เงื่อนไขใหม่:** ข้ามกลุ่มที่ทุกแถวมีค่า "Cancelled"
    const allCancelled = groupRows.every(r => String(r.status).toLowerCase() === "cancelled");
    if (allCancelled) {
      continue;
    }
    
    // สมมุติว่า Symbol จะเหมือนกันในกลุ่ม ใช้แถวแรก
    const symbol = groupRows[0].symbol;
    // คำนวณ Overall Status ตามเงื่อนไข
    const overallStatus = calcOverallStatus(groupRows);
    // ดึงรายการ alertType Triggered ทั้งหมด
    const alertTypes = groupRows.filter(r => String(r.status).toLowerCase() === "triggered")
                                .map(r => r.alertType)
                                .join(" + ");
    // เลือก CreatedAt เป็นวันที่เก่าสุด
    let createdAts = groupRows.map(r => new Date(r.createdAt));
    createdAts = createdAts.filter(d => !isNaN(d.getTime()));
    const createdAt = createdAts.length > 0 ?
      new Date(Math.min.apply(null, createdAts)).toLocaleString("th-TH") :
      groupRows[0].createdAt;
    
    ordersSheet.appendRow([symbol, overallStatus, runId, alertTypes, createdAt]);
  }
  
  Logger.log("สร้างชีท Orders เรียบร้อยแล้ว");
}
//////////////////////////////////////////////////

/**
 * ดึงข่าวเศรษฐกิจ High-impact ล่วงหน้าเป็นชั่วโมง
 * @param {string} symbol  เช่น "EUR/USD" หรือ "XAU/USD"
 * @param {number} hoursAhead ระยะเวลาข้างหน้า (ชั่วโมง) ที่ต้องการกรอง
 * @return {Array<Object>}  รายการข่าวสำคัญ
 */
function getUpcomingNews(symbol, hoursAhead = 6) {
  const news=taproNewsCheck_(symbol),now=Date.now()/1000,to=now+Math.max(0,Number(hoursAhead)||0)*3600;
  return news.ok ? (news.events||[]).filter(e=>e.timestamp>=now&&e.timestamp<=to)
    .map(e=>({...e,date:new Date(e.timestamp*1000).toISOString(),importance:e.impact})) : [];
}

/**
 * ตรวจช่วงข่าวจาก NEWS_BEFORE_MINUTES / NEWS_AFTER_MINUTES ด้านบนสุด
 * @param {string} symbol
 * @param {number} windowHours เก็บไว้เพื่อ compatibility เท่านั้น ไม่ใช้แทนค่าตั้งนาที
 * @return {boolean}
 */
function isHighImpactWindow(symbol, windowHours = 1) {
  // Legacy hours argument intentionally ignored: every entry path uses top-of-file minutes.
  return !taproNewsCheck_(symbol).canTrade;
}

function checkRequiredProperties() {
  const requiredProps = ['MODEL', 'SHEET_ID', 'ADMIN_EMAIL', 'FMP_CANDLE', 'OPENAI_API_KEY'];
  const props = PropertiesService.getScriptProperties();
  
  for (let prop of requiredProps) {
    if (!props.getProperty(prop)) {
      throw new Error(`ไม่พบ Property: ${prop} กรุณาตั้งค่าใน Script Properties`);
    }
  }
}

/**
 * วิเคราะห์โครงสร้างของ Wick
 */
function analyzeWickStructure(candle) {
  const body = Math.abs(candle.close - candle.open);
  const upperWick = candle.high - Math.max(candle.open, candle.close);
  const lowerWick = Math.min(candle.open, candle.close) - candle.low;
  const totalRange = candle.high - candle.low;
  
  const upperWickPercent = (upperWick / totalRange * 100).toFixed(1);
  const lowerWickPercent = (lowerWick / totalRange * 100).toFixed(1);
  
  if (upperWick > body * 2) return `LongUpperWick(${upperWickPercent}%)`;
  if (lowerWick > body * 2) return `LongLowerWick(${lowerWickPercent}%)`;
  if (body > totalRange * 0.8) return `StrongBody`;
  return `Balanced`;
}

/**
 * วิเคราะห์ Price Action
 */
function analyzePriceAction(candles) {
  if (!candles || candles.length < 3) return 'Insufficient';
  
  const latest = candles[0];
  const prev1 = candles[1];
  const prev2 = candles[2];
  
  // ตรวจสอบ Pattern
  if (latest.h > prev1.h && latest.l > prev1.l) return 'HigherHighLow';
  if (latest.h < prev1.h && latest.l < prev1.l) return 'LowerHighLow';
  if (latest.c > latest.o && prev1.c < prev1.o) return 'BullishReversal';
  if (latest.c < latest.o && prev1.c > prev1.o) return 'BearishReversal';
  
  // ตรวจสอบ Consolidation
  const range1 = latest.h - latest.l;
  const range2 = prev1.h - prev1.l;
  const avgRange = (range1 + range2) / 2;
  
  if (range1 < avgRange * 0.5) return 'Consolidation';
  if (range1 > avgRange * 1.5) return 'Expansion';
  
  return 'Neutral';
}

/**
 * วิเคราะห์ Micro Structure
 */
function analyzeMicroStructure(candles) {
  if (!candles || candles.length < 10) return 'Insufficient';
  
  const recent = candles.slice(0, 10);
  const highs = recent.map(c => c.h);
  const lows = recent.map(c => c.l);
  
  const highestHigh = Math.max(...highs);
  const lowestLow = Math.min(...lows);
  const currentPrice = recent[0].c;
  
  const position = ((currentPrice - lowestLow) / (highestHigh - lowestLow) * 100).toFixed(1);
  
  if (position > 80) return `NearHigh(${position}%)`;
  if (position < 20) return `NearLow(${position}%)`;
  if (position > 45 && position < 55) return `MidRange(${position}%)`;
  return `Position(${position}%)`;
}

/**
 * หา Entry Signals
 */
function findEntrySignals(candles) {
  if (!candles || candles.length < 5) return 'NoSignal';
  
  const signals = [];
  const latest = candles[0];
  const prev = candles[1];
  
  // Pin Bar
  const body = Math.abs(latest.c - latest.o);
  const totalRange = latest.h - latest.l;
  if (body < totalRange * 0.3) {
    const upperWick = latest.h - Math.max(latest.o, latest.c);
    const lowerWick = Math.min(latest.o, latest.c) - latest.l;
    if (upperWick > body * 2) signals.push('BearishPin');
    if (lowerWick > body * 2) signals.push('BullishPin');
  }
  
  // Engulfing
  if (latest.c > latest.o && prev.c < prev.o && 
      latest.o < prev.c && latest.c > prev.o) {
    signals.push('BullishEngulfing');
  }
  if (latest.c < latest.o && prev.c > prev.o && 
      latest.o > prev.c && latest.c < prev.o) {
    signals.push('BearishEngulfing');
  }
  
  return signals.length > 0 ? signals.join('+') : 'NoPattern';
}

/**
 * วิเคราะห์ Liquidity Zones
 */
function analyzeLiquidityZones(candles) {
  if (!candles || candles.length < 20) return 'Insufficient';
  
  const recent = candles.slice(0, 20);
  const volumes = recent.map(c => c.volume || 1); // ถ้าไม่มี volume ใช้ 1
  const avgVolume = volumes.reduce((sum, v) => sum + v, 0) / volumes.length;
  
  const highVolumeCandles = recent.filter((c, i) => (c.volume || 1) > avgVolume * 1.5);
  
  if (highVolumeCandles.length > 5) return 'HighLiquidity';
  if (highVolumeCandles.length < 2) return 'LowLiquidity';
  return 'NormalLiquidity';
}

function calculateMACD(candles, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  if (!candles || candles.length < slowPeriod + signalPeriod) return null;

  const prices = candles.map(c => Number(c.c));
  if (prices.some(v => !Number.isFinite(v))) return null;

  const fastSeries = calculateEMA(prices, fastPeriod);
  const slowSeries = calculateEMA(prices, slowPeriod);

  if (!Array.isArray(fastSeries) || !Array.isArray(slowSeries) ||
      fastSeries.length === 0 || slowSeries.length === 0) {
    return null;
  }

  const macdSeries = [];
  for (let i = 0; i < prices.length; i++) {
    const fast = fastSeries[i];
    const slow = slowSeries[i];
    macdSeries.push(
      Number.isFinite(fast) && Number.isFinite(slow)
        ? (fast - slow)
        : null
    );
  }

  const validMacd = macdSeries.filter(v => Number.isFinite(v));
  if (validMacd.length < signalPeriod) return null;

  const signalSeries = calculateEMA(validMacd, signalPeriod);
  if (!Array.isArray(signalSeries) || signalSeries.length === 0) return null;

  const macdLine = macdSeries[0];
  const signalLine = signalSeries[0];

  if (!Number.isFinite(macdLine) || !Number.isFinite(signalLine)) return null;

  const histogram = macdLine - signalLine;

  let signal = 'Neutral';
  if (macdLine > signalLine && histogram > 0 && macdLine > 0) {
    signal = 'StrongBullish';
  } else if (macdLine > signalLine && histogram > 0) {
    signal = 'Bullish';
  } else if (macdLine < signalLine && histogram < 0 && macdLine < 0) {
    signal = 'StrongBearish';
  } else if (macdLine < signalLine && histogram < 0) {
    signal = 'Bearish';
  }

  return {
    signal,
    histogram,
    macdLine,
    signalLine
  };
}

/**
 * คำนวณ Bollinger Bands
 */
function calculateBollingerBands(candles, period = 20, stdDev = 2) {
  if (!candles || candles.length < period) return null;
  
  const prices = candles.slice(0, period).map(c => c.c);
  const sma = prices.reduce((sum, p) => sum + p, 0) / period;
  
  const variance = prices.reduce((sum, p) => sum + Math.pow(p - sma, 2), 0) / period;
  const standardDeviation = Math.sqrt(variance);
  
  const upperBand = sma + (standardDeviation * stdDev);
  const lowerBand = sma - (standardDeviation * stdDev);
  const currentPrice = candles[0].c;
  
  let position = 'Middle';
  if (currentPrice > upperBand) position = 'AboveUpper';
  else if (currentPrice < lowerBand) position = 'BelowLower';
  else if (currentPrice > sma) position = 'UpperHalf';
  else position = 'LowerHalf';
  
  return { upperBand, lowerBand, sma, position };
}

/**
 * วิเคราะห์ Market Session
 */
function analyzeMarketSession() {
  const now = new Date();
  const utcHour = now.getUTCHours();
  
  if (utcHour >= 0 && utcHour < 9) return 'Asian Session (Low Volatility)';
  if (utcHour >= 9 && utcHour < 16) return 'London Session (High Volatility)';
  if (utcHour >= 16 && utcHour < 21) return 'NY Session (High Volatility)';
  return 'Off-Hours (Very Low Volatility)';
}

/**
 * วิเคราะห์ Volatility Profile
 */
function analyzeVolatilityProfile(candles) {
  if (!candles || candles.length < 10) return 'Unknown';
  
  const recent = candles.slice(0, 10);
  const ranges = recent.map(c => (c.h - c.l) / c.c * 100);
  const avgRange = ranges.reduce((sum, r) => sum + r, 0) / ranges.length;
  
  if (avgRange > 2) return 'High';
  if (avgRange < 0.5) return 'Low';
  return 'Normal';
}

/**
 * สร้าง Flex Message สำหรับการแจ้งเตือน Alert
 */
function createAlertFlexMessage(alertData, username) {
  const { symbol, alertType, currentPrice, targetPrice, type, finalMessage } = alertData;

  /* สี + ไอคอนแต่ละ Alert */
  const colorMap = {
    Entry : '#00C851', SL   : '#FF4444',
    TP1   : '#FF8800', TP2  : '#FF6600',
    TP3   : '#FF4400', TPMost:'#0099CC'
  };
  const iconMap = {
    Entry : '🟢', SL   : '🔴',
    TP1   : '🟡', TP2  : '🟠',
    TP3   : '🟣', TPMost:'🔵'
  };

  const alertColor = colorMap[alertType] || '#666666';
  const alertIcon  = iconMap[alertType]  || '⚪';

  return {
    type : 'flex',
    altText : `${alertType} Alert: ${symbol}`,
    contents : {
      type : 'bubble',
      size : 'kilo',

      /* ─ Header ─ */
      header : {
        type : 'box', layout : 'vertical', paddingAll : 'md',
        backgroundColor : alertColor,
        contents : [{
          type : 'text',
          text : `${alertIcon} ${alertType} TRIGGERED`,
          size : 'lg', weight : 'bold', color : '#FFFFFF', align : 'center'
        }]
      },

      /* ─ Body ─ */
      body : {
        type : 'box', layout : 'vertical', paddingAll : 'md', spacing : 'sm',
        contents : [
          /* === ★ USER ROW – เข้ม/ใหญ่/สีฟ้า === */
          {
            type : 'box', layout : 'horizontal',
            contents : [
              { type:'text', text:'User:', size:'sm', color:'#666666', flex:2 },
              { type:'text', text:username || 'N/A',
                size:'md', weight:'bold', color:'#2962FF', flex:3, align:'end' }
            ]
          },
          infoRow('Symbol',        symbol),
          infoRow('Type',          type),
          infoRow('Target',        formatDecimal(symbol, targetPrice)),
          infoRow('Current',       formatDecimal(symbol, currentPrice), alertColor),
          { type:'separator', margin:'md' },
          { type:'text', text:finalMessage, size:'sm', color:'#333333', wrap:true, margin:'md' }
        ]
      },

      /* ─ Footer ─ */
      footer : {
        type : 'box', layout : 'vertical', paddingAll : 'sm',
        contents : [{
          type : 'text',
          text : `⏰ ${new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})}`,
          size : 'xs', color : '#999999', align : 'center'
        }]
      }
    }
  };

  /* ---------- helper ภายใน ---------- */
  function infoRow(label, value, color='#666666') {
    return {
      type : 'box', layout : 'horizontal',
      contents : [
        { type:'text', text:`${label}:`, size:'sm', color:'#666666', flex:2 },
        { type:'text', text:value || 'N/A',
          size:'sm', weight:'bold', color:color, flex:3, align:'end' }
      ]
    };
  }
}

/**
 * วิเคราะห์ Price Action Pattern
 */
function analyzePriceActionPattern(candles) {
  if (!candles || candles.length < 5) {
    return {
      pattern: 'Insufficient Data',
      candleType: 'Unknown',
      wickAnalysis: 'N/A',
      levelTest: 'N/A'
    };
  }

  const latest = candles[0];
  const prev = candles[1];
  
  // วิเคราะห์ Candle Pattern
  let pattern = 'Neutral';
  const body = Math.abs(latest.c - latest.o);
  const totalRange = latest.h - latest.l;
  const upperWick = latest.h - Math.max(latest.o, latest.c);
  const lowerWick = Math.min(latest.o, latest.c) - latest.l;
  
  // Pin Bar Detection
  if (body < totalRange * 0.3) {
    if (upperWick > body * 2) pattern = 'Bearish Pin Bar';
    else if (lowerWick > body * 2) pattern = 'Bullish Pin Bar';
  }
  
  // Engulfing Pattern
  if (latest.c > latest.o && prev.c < prev.o && 
      latest.o < prev.c && latest.c > prev.o) {
    pattern = 'Bullish Engulfing';
  } else if (latest.c < latest.o && prev.c > prev.o && 
             latest.o > prev.c && latest.c < prev.o) {
    pattern = 'Bearish Engulfing';
  }
  
  // Candle Type
  let candleType = 'Neutral';
  if (body > totalRange * 0.7) candleType = 'Strong Body';
  else if (body < totalRange * 0.3) candleType = 'Doji/Spinning Top';
  else candleType = 'Normal';
  
  // Wick Analysis
  const wickAnalysis = analyzeWickStructure(latest);
  
  // Level Test
  const recent5 = candles.slice(0, 5);
  const highestHigh = Math.max(...recent5.map(c => c.h));
  const lowestLow = Math.min(...recent5.map(c => c.l));
  const currentPos = ((latest.c - lowestLow) / (highestHigh - lowestLow) * 100).toFixed(1);
  const levelTest = `Position: ${currentPos}% of recent range`;
  
  return {
    pattern: pattern,
    candleType: candleType,
    wickAnalysis: wickAnalysis,
    levelTest: levelTest
  };
}

function calculateSwingSignificance(candles, index, type) {
  const current = candles[index];
  let significance = 1;
  
  // ตรวจสอบขนาดของ swing
  const range = Math.abs(current.h - current.l);
  const avgRange = calculateAverageRange(candles, index, 10);
  if (range > avgRange * 1.5) significance += 2;
  
  // ตรวจสอบ volume (ถ้ามี)
  if (current.volume) {
    const avgVolume = calculateAverageVolume(candles, index, 10);
    if (current.volume > avgVolume * 1.3) significance += 1;
  }
  
  // ตรวจสอบการ retest
  const retests = countNearbyTouches(candles, index, type === 'high' ? current.h : current.l, 5);
  significance += Math.min(retests, 3);
  
  return significance;
}
function countLevelTests(candles, level, type) {
  let tests = 0;
  const tolerance = Math.abs(level) * 0.001; // 0.1% tolerance
  
  candles.forEach(candle => {
    if (type === 'resistance') {
      if (Math.abs(candle.h - level) <= tolerance || 
          (candle.h >= level - tolerance && candle.c < level)) {
        tests++;
      }
    } else {
      if (Math.abs(candle.l - level) <= tolerance || 
          (candle.l <= level + tolerance && candle.c > level)) {
        tests++;
      }
    }
  });
  
  return tests;
}
function groupNearbyLevels(levels, tolerance) {
  const groups = [];
  const processed = new Set();
  
  levels.forEach((level, index) => {
    if (processed.has(index)) return;
    
    const group = [level];
    processed.add(index);
    
    // หา levels ที่ใกล้เคียง
    levels.forEach((otherLevel, otherIndex) => {
      if (otherIndex !== index && !processed.has(otherIndex)) {
        const priceDiff = Math.abs(level.price - otherLevel.price);
        const relativeTolerance = Math.max(level.price, otherLevel.price) * tolerance;
        
        if (priceDiff <= relativeTolerance) {
          group.push(otherLevel);
          processed.add(otherIndex);
        }
      }
    });
    
    groups.push(group);
  });
  
  return groups;
}
function calculateLevelStrength(levelGroup) {
  if (levelGroup.length === 0) return null;
  
  // คำนวณราคาเฉลี่ยถ่วงน้ำหนัก
  let totalWeight = 0;
  let weightedPrice = 0;
  
  levelGroup.forEach(level => {
    const weight = level.weight * level.significance;
    weightedPrice += level.price * weight;
    totalWeight += weight;
  });
  
  const avgPrice = weightedPrice / totalWeight;
  
  // คำนวณความแข็งแรง
  let strength = 0;
  
  // จำนวน timeframes ที่ confirm
  const uniqueTimeframes = new Set(levelGroup.map(l => l.timeframe));
  strength += uniqueTimeframes.size * 2;
  
  // จำนวนครั้งที่ถูก test
  const totalTests = levelGroup.reduce((sum, l) => sum + l.tests, 0);
  strength += Math.min(totalTests, 5);
  
  // น้ำหนักรวม
  strength += Math.min(totalWeight / 2, 3);
  
  // ความใหม่ของ level (level ใหม่ได้คะแนนมากกว่า)
  const avgAge = levelGroup.reduce((sum, l) => sum + l.age, 0) / levelGroup.length;
  strength += Math.max(0, 3 - (avgAge / 20));
  
  // ประเภทของ level
  const types = levelGroup.map(l => l.type);
  const levelType = types.includes('Resistance') && types.includes('Support') 
    ? 'Support/Resistance' 
    : types[0];
  
  return {
    price: avgPrice,
    type: levelType,
    strength: Math.min(10, Math.round(strength)),
    tests: totalTests,
    timeframes: Array.from(uniqueTimeframes),
    components: levelGroup.length,
    significance: levelGroup.reduce((sum, l) => sum + l.significance, 0) / levelGroup.length
  };
}
function calculateAverageRange(candles, startIndex, period) {
  const endIndex = Math.min(startIndex + period, candles.length);
  let totalRange = 0;
  let count = 0;
  
  for (let i = startIndex; i < endIndex; i++) {
    totalRange += Math.abs(candles[i].h - candles[i].l);
    count++;
  }
  
  return count > 0 ? totalRange / count : 0;
}
function calculateAverageVolume(candles, startIndex, period) {
  const endIndex = Math.min(startIndex + period, candles.length);
  let totalVolume = 0;
  let count = 0;
  
  for (let i = startIndex; i < endIndex; i++) {
    if (candles[i].volume) {
      totalVolume += candles[i].volume;
      count++;
    }
  }
  
  return count > 0 ? totalVolume / count : 1;
}

function countNearbyTouches(candles, centerIndex, level, range) {
  let touches = 0;
  const tolerance = Math.abs(level) * 0.002;
  const startIndex = Math.max(0, centerIndex - range);
  const endIndex = Math.min(candles.length, centerIndex + range + 1);
  
  for (let i = startIndex; i < endIndex; i++) {
    if (i === centerIndex) continue;
    
    const candle = candles[i];
    if (Math.abs(candle.h - level) <= tolerance || 
        Math.abs(candle.l - level) <= tolerance) {
      touches++;
    }
  }
  
  return touches;
}

/**
 * คำนวณ Advanced Indicators
 */
function calculateAdvancedIndicators(candles, tradeType, atr) {
  const basic = calculateIndicators(candles, tradeType, atr);
  
  // เพิ่มข้อมูลเสริม
  const rsiDivergence = basic.bullishDiv ? 'Bullish' : 
                       basic.bearishDiv ? 'Bearish' : 'None';
  
  const rsiMomentum = basic.rsi > 60 ? 'Accelerating' : 
                     basic.rsi < 40 ? 'Decelerating' : 'Neutral';
  
  const stochCrossover = basic.stochSignal.includes('Cross') ? 'Recent' : 'None';
  
  // คำนวณ MACD เพิ่มเติม
  const macdRes = calculateMACD(candles);
  
  // Bollinger Bands
  const bbRes = calculateBollingerBands(candles);
  
  // ATR Percentile
  const atrPct = atrPercentile(candles) * 100;
  
  return {
    ...basic,
    rsiDivergence: rsiDivergence,
    rsiMomentum: rsiMomentum,
    stochCrossover: stochCrossover,
    macdHistogram: macdRes?.histogram || 0,
    macdSignalLine: macdRes?.signalLine || 0,
    bbPosition: bbRes?.position || 'Middle',
    bbSqueeze: false, // ต้องคำนวณเพิ่มเติม
    bbExpansion: 'Normal',
    atrPercentile: Math.round(atrPct),
    volatilityState: atrPct > 80 ? 'High' : atrPct < 20 ? 'Low' : 'Normal'
  };
}

/**
 * ฟังก์ชันช่วยสำหรับวิเคราะห์ทิศทางเทรนด์
 */
function analyzeTrendDirection(candles) {
  if (!candles || candles.length < 3) return 'Sideways';
  
  const recent = candles.slice(0, 5);
  const highs = recent.map(c => c.h);
  const lows = recent.map(c => c.l);
  
  const highsIncreasing = highs[0] > highs[2] && highs[1] > highs[3];
  const lowsIncreasing = lows[0] > lows[2] && lows[1] > lows[3];
  
  const highsDecreasing = highs[0] < highs[2] && highs[1] < highs[3];
  const lowsDecreasing = lows[0] < lows[2] && lows[1] < lows[3];
  
  if (highsIncreasing && lowsIncreasing) return 'Bullish';
  if (highsDecreasing && lowsDecreasing) return 'Bearish';
  return 'Sideways';
}

function calculateTrendStrength(candles) {
  if (!candles || candles.length < 5) return 3;
  
  const recent = candles.slice(0, 10);
  let strength = 5; // เริ่มต้นที่ 5
  
  // ตรวจสอบความสม่ำเสมอของเทรนด์
  const closes = recent.map(c => c.c);
  let upMoves = 0, downMoves = 0;
  
  for (let i = 0; i < closes.length - 1; i++) {
    if (closes[i] > closes[i + 1]) upMoves++;
    else if (closes[i] < closes[i + 1]) downMoves++;
  }
  
  const dominantMoves = Math.max(upMoves, downMoves);
  const consistency = dominantMoves / (closes.length - 1);
  
  if (consistency >= 0.8) strength += 3;
  else if (consistency >= 0.6) strength += 1;
  else if (consistency < 0.4) strength -= 2;
  
  return Math.max(1, Math.min(10, strength));
}

/**
 * ฟังก์ชันสำหรับ hasTp1Triggered
 */
function hasTp1Triggered(runId, symbol) {
  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const currentRunId = String(rows[i][7]).trim();
    const currentSymbol = String(rows[i][2]).trim();
    const alertType = rows[i][8];
    const status = rows[i][6];

    if (currentRunId === String(runId).trim() && 
        currentSymbol === String(symbol).trim() && 
        alertType === 'TP1' && 
        status === 'Triggered') {
      return true;
    }
  }
  return false;
}

/**
 * ฟังก์ชันสำหรับ getOrderResultColor
 */
function getOrderResultColor(result) {
  switch(result) {
    case "TPMost": return "#3b82f6";
    case "TP3": return "#8b5cf6";
    case "TP2": return "#f97316";
    case "TP1": return "#eab308";
    case "SL": return "#ef4444";
    case "ตกรถ": return "#6b7280";
    default: return "#374151";
  }
}

/************************************************************
 * Get Triggered Statistics for a specific user
 ************************************************************/
function getTriggeredCount(username) {
  if (!username) {
    return { success: false, message: 'Username is required.' };
  }
  try {
    const sheet = getStatSheet();
    const data = sheet.getDataRange().getValues();
    const counts = {
      Entry: 0,
      TP1: 0,
      TP2: 0,
      TP3: 0,
      TPMost: 0,
      SL: 0,
      'ตกรถ': 0 // Key for "ตกรถ"
    };

    // เราจะวนลูปจากแถวล่างขึ้นบนเพื่อประสิทธิภาพที่ดีกว่าถ้าข้อมูลเยอะ
    for (let i = data.length - 1; i > 0; i--) {
      const row = data[i];
      const rowUsername = row[1]; // Column B: Username
      const alertType = row[4];   // Column E: Alert Type
      const message = row[8];     // Column I: Message

      if (rowUsername && rowUsername.toLowerCase() === username.toLowerCase()) {
        // ตรวจสอบเงื่อนไข "ตกรถ" จาก message
        if (message && message.includes('ตกรถ')) {
          counts['ตกรถ'] = (counts['ตกรถ'] || 0) + 1;
        } else if (counts.hasOwnProperty(alertType)) {
          counts[alertType]++;
        }
      }
    }
    return counts;
  } catch (e) {
    Logger.log('Error in getTriggeredCount: ' + e.message);
    return { error: e.message };
  }
}

/**
 * วิเคราะห์สาเหตุที่ไม่ผ่าน QC แบบละเอียด (แบบอ่านง่าย)
 */
function analyzeQCFailureDetails(failReasons, symbol, alerts, indicators, marketData) {
  let details = [];
  
  if (failReasons.includes("Low RR") || failReasons.includes("TPMost too far from Entry")) {
    const entry = alerts?.find(a => a.alertType === 'Entry');
    const sl = alerts?.find(a => a.alertType === 'SL');
    const tp = alerts?.find(a => a.alertType === 'TPMost');
    
    if (entry && sl && tp) {
      const rr = Math.abs(tp.price - entry.price) / Math.abs(entry.price - sl.price);
      details.push(`Risk:Reward อยู่ที่ ${rr.toFixed(2)}:1 (ต้องการอย่างน้อย 2:1)`);
    } else {
      details.push(`ระยะห่าง Take Profit ไม่เหมาะสมกับ Stop Loss`);
    }
  }
  
  if (failReasons.includes("Indicator misalignment") || 
      failReasons.includes("Stoch") || 
      failReasons.includes("MACD") ||
      failReasons.includes("RSI")) {
    details.push(`Indicators ยังไม่เข้าจังหวะที่เหมาะสมสำหรับเข้าเทรด`);
  }
  
  if (failReasons.includes("ATR violation")) {
    details.push(`ระยะห่าง Stop Loss/Take Profit ไม่สอดคล้องกับความผันผวนของตลาด`);
  }
  
  if (failReasons.includes("Divergence")) {
    details.push(`ยังไม่พบ Divergence ที่ชัดเจนเพียงพอ`);
  }
  
  if (failReasons.includes("Entry")) {
    details.push(`จุดเข้าเทรดยังไม่เหมาะสม รอจังหวะที่ดีกว่า`);
  }
  
  return details;
}

/**
 * แนะนำวิธีปรับปรุงสัญญาณ (แบบสรุปง่าย ๆ)
 */
function suggestImprovements(failReasons, tradeType, symbol, marketCondition) {
  let suggestions = [];
  
  // สรุปสาเหตุหลัก
  const hasRRIssue = failReasons.some(r => r.includes("RR") || r.includes("TPMost"));
  const hasIndicatorIssue = failReasons.some(r => ["Stoch", "MACD", "RSI", "Indicator"].some(ind => r.includes(ind)));
  const hasEntryIssue = failReasons.includes("Entry");
  const hasDivergenceIssue = failReasons.includes("Divergence");
  
  if (hasRRIssue) {
    suggestions.push(`รอให้ราคาเข้าใกล้ Support/Resistance มากขึ้น เพื่อ Risk:Reward ที่ดีกว่า`);
  }
  
  if (hasIndicatorIssue) {
    if (marketCondition.volatility === 'LOW') {
      suggestions.push(`ตลาดเคลื่อนไหวน้อย รอ Session ที่มี Volume สูงกว่า`);
    } else {
      suggestions.push(`รอให้ Indicators เข้าจังหวะที่สอดคล้องกันมากขึ้น`);
    }
  }
  
  if (hasEntryIssue) {
    suggestions.push(`รอการ Retest ของ Key Level หรือ Break of Structure ที่ชัดเจน`);
  }
  
  if (hasDivergenceIssue) {
    suggestions.push(`รอให้เกิด Divergence ที่ชัดเจนระหว่างราคาและ Oscillator`);
  }
  
  // คำแนะนำทั่วไปตาม Market Condition
  if (marketCondition.trend === 'SIDEWAYS') {
    suggestions.push(`ตลาดเคลื่อนไหวในช่วง รอ Breakout ที่ชัดเจน`);
  }
  
  if (suggestions.length === 0) {
    suggestions.push(`รอสัญญาณที่มีคุณภาพดีกว่า`);
  }
  
  return suggestions;
}

function assessCurrentMarketCondition(symbol, structuralData) {
  var condition = {
    trend: 'UNCLEAR',
    volatility: 'NORMAL',
    strength: 'WEAK'
  };

  try {
    var tradeType = autoDetectTradeType(symbol);
    var ctx = analyzeTrend15m(symbol);

    if (ctx.trend === 'Bullish') condition.trend = 'UPTREND';
    else if (ctx.trend === 'Bearish') condition.trend = 'DOWNTREND';
    else condition.trend = 'SIDEWAYS';

    var atr = getAdaptiveATR(symbol, tradeType, 14, 10);
    var avgATR = calculateAverageATR(symbol, 20, tradeType);

    if (atr && avgATR) {
      var ratio = atr / avgATR;

      if (ratio > 1.80) condition.volatility = 'HIGH';
      else if (ratio < 0.75) condition.volatility = 'LOW';
      else condition.volatility = 'NORMAL';

      if (ratio > 1.35 || ctx.strength >= 14) condition.strength = 'STRONG';
      else if (ratio > 0.95 || ctx.strength >= 8) condition.strength = 'NORMAL';
      else condition.strength = 'WEAK';
    } else {
      if (ctx.strength >= 14) condition.strength = 'STRONG';
      else if (ctx.strength >= 8) condition.strength = 'NORMAL';
      else condition.strength = 'WEAK';
    }

    if (condition.trend === 'UNCLEAR' && structuralData && Array.isArray(structuralData)) {
      var h4Data = structuralData.find(function(d) {
        return d && d.timeframe === '4h' && d.candles && d.candles.length > 10;
      });

      if (h4Data) {
        var candles = h4Data.candles.slice(0, 10);
        var higherHighs = 0;
        var lowerLows = 0;

        for (var i = 1; i < candles.length; i++) {
          if (candles[i].h > candles[i - 1].h) higherHighs++;
          if (candles[i].l < candles[i - 1].l) lowerLows++;
        }

        if (higherHighs > lowerLows + 2) condition.trend = 'UPTREND';
        else if (lowerLows > higherHighs + 2) condition.trend = 'DOWNTREND';
        else condition.trend = 'SIDEWAYS';
      }
    }

  } catch (error) {
    L('❌ Error in assessCurrentMarketCondition: ' + error.message);
  }

  return condition;
}

function calculateAverageATR(symbol, periods, tradeType) {
  periods = periods || 20;

  try {
    var type = String(tradeType || autoDetectTradeType(symbol) || 'daytrade').toLowerCase().trim();
    var tf = '15m';

    if (type === 'scalping') tf = '5m';
    else if (type === 'swingtrade') tf = '1h';

    var data = getForexDataCached(symbol, tf);
    if (!data || !data.candles || data.candles.length < (periods + 20)) {
      var currentATR = getAdaptiveATR(symbol, type, 14, 10);
      return currentATR || 0.001;
    }

    var atrList = [];
    var maxPeriods = Math.min(periods, data.candles.length - 15);

    for (var i = 0; i < maxPeriods; i++) {
      var atr = calculateATR(data.candles.slice(i), 14);
      if (atr && atr > 0) atrList.push(atr);
    }

    if (!atrList.length) {
      var fallbackATR = getAdaptiveATR(symbol, type, 14, 10);
      return fallbackATR || 0.001;
    }

    var sum = atrList.reduce(function(a, b) { return a + b; }, 0);
    return sum / atrList.length;

  } catch (error) {
    L('❌ Error calculating average ATR: ' + error.message);
    var currentATR = getAdaptiveATR(symbol, tradeType || 'daytrade', 14, 10);
    return currentATR || 0.001;
  }
}

/**
 * คำนวณเวลารอที่เหมาะสมตาม Market Condition
 */
function calculateSmartWaitTime(failReasons, tradeType, symbol, marketCondition) {
  let baseWait = tradeType === 'daytrade' ? 15 : 60;
  
  // ปรับตาม Market Condition
  if (marketCondition.volatility === 'LOW') baseWait *= 1.5;
  if (marketCondition.trend === 'SIDEWAYS') baseWait *= 1.3;
  
  // ปรับตามสาเหตุ
  const severityMap = {
    "Low RR": 1.2,
    "Market structure unclear": 1.5,
    "Indicator misalignment": 1.1,
    "Price action weak": 1.3,
    "ATR violation": 1.2
  };
  
  let multiplier = 1;
  failReasons.forEach(reason => {
    if (severityMap[reason]) {
      multiplier = Math.max(multiplier, severityMap[reason]);
    }
  });
  
  return Math.round(baseWait * multiplier);
}

/**
 * ส่ง event แบบ fire-and-forget ไม่ให้ล้มงานหลัก
 */
function postAnalyticsEvent(payload) {
  if (!ANALYTICS_ENDPOINT) return;
  try {
    UrlFetchApp.fetch(ANALYTICS_ENDPOINT, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: true,
      escaping: false,
      validateHttpsCertificates: true,
      timeout: ANALYTICS_TIMEOUT_MS
    });
  } catch (e) {
    Logger.log('⚠️ Analytics POST error: ' + e.message);
  }
}

function buildReasoningConfig(modelId, routeBaseUrl) {
  return {};
}

function manualCleanupTPM() {
  cleanupOrphanTPMostCounters();
}

function autoAnalyzeSymbolsScheduler() {
  const FUNCTION_NAME = 'autoAnalyzeSymbolsScheduler';
  const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  const now = new Date();

  // ===== 1) ตรวจ trigger ของตัวเอง ถ้ายังไม่มีให้สร้าง =====
  const triggers = ScriptApp.getProjectTriggers();
  const hasOwnTrigger = triggers.some(t => t.getHandlerFunction() === FUNCTION_NAME);

  if (!hasOwnTrigger) {
    ScriptApp.newTrigger(FUNCTION_NAME)
      .timeBased()
      .everyHours(1)
      .create();

    Logger.log(`✅ Created hourly trigger for ${FUNCTION_NAME}`);
  }

  // ===== 2) เช็กวันและเวลา =====
  // ISO day: Monday=1 ... Sunday=7
  const day = Number(Utilities.formatDate(now, tz, 'u'));
  const hour = Number(Utilities.formatDate(now, tz, 'H'));
  const nowText = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss');

  let allowed = false;

  if (day === 1) {
    // Monday: ตั้งแต่ 09:00 เป็นต้นไป
    allowed = hour >= 9;
  } else if (day >= 2 && day <= 4) {
    // Tuesday - Thursday: รันได้ทั้งวัน
    allowed = true;
  } else if (day === 5) {
    // Friday: ถึง 23:59
    allowed = hour <= 23;
  } else {
    // Saturday / Sunday
    allowed = false;
  }

  if (!allowed) {
    Logger.log(`⏸️ Skip ${FUNCTION_NAME} | Outside allowed window | ${nowText} (${tz})`);
    return;
  }

  // ===== 3) อยู่ในช่วงเวลาที่กำหนด → เรียกฟังก์ชันหลัก =====
  Logger.log(`▶️ Run autoAnalyzeSymbols | ${nowText} (${tz})`);
  autoAnalyzeSymbols();
}

// Diagnostic: calls the configured model, but never creates alerts or sends messages.
function diagnoseAIAlerts() {
  const symbol = Analyze_Symbol[0];
  const tradeType = autoDetectTradeType(symbol);
  const tf = getAnalysisTfPack(tradeType, symbol);
  const structural = tf.s.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const confirmation = tf.c.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const entry = tf.e.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const atr = getAdaptiveATR(symbol, tradeType);
  const prompt = generateAdvancedMultiTimeframePrompt(symbol, structural, confirmation, entry, tradeType, atr, null, []);
  if(taproIsXauUsd_(symbol)&&!checkAnalysisFreshness([...structural,...confirmation,...entry],3,symbol).ok)
    return {success:false,status:'DATA_STALE',skipped:true,aiSkipped:true};
  const result = callaiAPI(AUTO_AI_MODEL, prompt, 0.15, 0.80, 3);
  Logger.log('DIAG RAW RESPONSE: ' + JSON.stringify(result.content));
  if (!result.content) throw new Error(result.error || 'Empty model response');
  const parsed = parseAIAnalysisResult_(result.content, symbol, tradeType, 'DIAGNOSTIC', structural, confirmation, atr);
  Logger.log('DIAG RESULT: ' + JSON.stringify(parsed));
  if (parsed.status === 'REJECTED') throw new Error(parsed.reason);
  if (parsed.status === 'NO_TRADE') Logger.log(buildNoTradeResult_(parsed, symbol, AUTO_AI_MODEL, 'DIAGNOSTIC', result.cost).message);
  Logger.log('DIAG COMPLETE: no trading alerts created and no messages sent');
}


// A model may validly decline a trade. Do not confuse that decision with malformed output.
function readAITradeDecision_(message) {
  const text = (typeof message === 'string' ? message : JSON.stringify(message || {}))
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\*\*|__/g, '').replace(/：/g, ':').trim();
  const label = /(?:^|[\n{|,])\s*["']?(?:TypeOrder|order[_ ]?type|decision|action)["']?\s*[:=|]\s*["']?([^\n"'|,}]+)/i.exec(text);
  let value = label ? label[1].trim() : '';
  let reason = '';
  try {
    const clean = text.replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\x60{3}\s*$/, '');
    const root = typeof message === 'object' ? message : JSON.parse(clean);
    const visit = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 4) return;
      const get = names => Object.keys(node).find(k => names.includes(k.toLowerCase().replace(/[_\s]/g, '')));
      const k = get(['typeorder', 'ordertype', 'decision', 'action']);
      if (!value && k && typeof node[k] === 'string') value = node[k];
      const r = get(['analysis', 'reason', 'explanation']);
      if (!reason && r && typeof node[r] === 'string') reason = node[r];
      Object.keys(node).forEach(k => { if (node[k] && typeof node[k] === 'object') visit(node[k], depth + 1); });
    };
    visit(root, 0);
  } catch (e) { /* Label format is also supported. */ }
  const normalized = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const noTrade = /^(?:invalid condition|no trade|wait|hold|งดเทรด|รอ)(?:\s*[:(\-]|$)/i.test(normalized);
  if (!reason) {
    const match = /(?:^|\n)\s*(?:Analysis|Reason|Explanation|เหตุผล)\s*[:=]\s*([\s\S]*?)(?=\n\s*(?:ScoreTotal|ScoreBreakdown|ConfidencePct|Horizon)\s*:|$)/i.exec(text);
    reason = match ? match[1].trim() : '';
  }
  return { noTrade: noTrade, type: value, reason: reason.slice(0, 1800) };
}

function parseAIAnalysisResult_(message, symbol, tradeType, runId, structural, confirmation, atr) {
  const decision = readAITradeDecision_(message);
  if (decision.noTrade) {
    return { status: 'NO_TRADE', alerts: [], reason: decision.reason || 'โมเดลยังไม่พบแผนที่ผ่านเงื่อนไข',levelAssessments:taproReadLevelAssessments_(message) };
  }
  const diagnostic = {};
  const alerts = parseAlertsFromMessage(message, symbol, tradeType, runId, structural, confirmation, atr, diagnostic);
  return alerts ? { status: 'VALID', alerts: alerts, reason: '' } : {
    status: 'REJECTED', alerts: [], reason: diagnostic.reason || 'ข้อมูลแผนไม่ครบหรือไม่ผ่านเงื่อนไขราคา'
  };
}

function buildNoTradeResult_(parsed, symbol, model, runId, cost) {
  const a=parsed.levelAssessments||{};
  const reviewLines=[['entry','EntryAssessment'],['sl','StopLossAssessment'],['tp','TakeProfitAssessment']]
    .filter(([key])=>a[key]).map(([key,label])=>label+': '+a[key]).join('\n');
  return {
    success: false, completed: true, skipped: true, status: 'NO_TRADE',
    alerts: [], qcResult: null, cost: cost, runId: runId,
    message: '⏸️ ' + symbol + ' | วิเคราะห์สำเร็จ แต่ยังไม่มีสัญญาณที่ผ่านเงื่อนไข\nเหตุผล: ' + parsed.reason +
      (reviewLines?'\n'+reviewLines:'')+'\nModel: ' + model + ' | Cost $' + Number(cost || 0).toFixed(6)
  };
}


// Isolated parser regression tests. No API calls, alert writes, or messages.
function testAIAlertsParser() {
  const originals = { price: getCurrentPrice, rules: taproAnalysisRules_, spread: getSymbolSpread, format: formatDecimal };
  let passed = 0;
  const assert = (condition, label) => { if (!condition) throw new Error('FAIL: ' + label); passed++; Logger.log('PASS: ' + label); };
  try {
    getCurrentPrice = () => 4410;
    taproAnalysisRules_ = () => ({ minTp1Rr: 1.1, maxTp1Rr: 1.3 });
    getSymbolSpread = () => 0.3;
    formatDecimal = (symbol, price) => Number(price).toFixed(2);
    const parse = text => parseAIAnalysisResult_(text, 'XAU/USD', 'daytrade', 'TEST', [], [], 10);
    const raw = 'TypeOrder: Invalid Condition\nEntry: 0\nStopLoss: 0\nTP1: 0\nAnalysis: Insufficient room for minimum RR.\nScoreTotal: 0';
    const skipped = parse(raw);
    assert(skipped.status === 'NO_TRADE' && skipped.alerts.length === 0 && skipped.reason.includes('Insufficient'), 'actual no-trade response');
    assert(parse('**TypeOrder:** Invalid Condition\nAnalysis: Wait for structure.').status === 'NO_TRADE', 'Markdown no-trade');
    assert(parse(JSON.stringify({ result: { order_type: 'NO_TRADE', reason: 'No setup' } })).status === 'NO_TRADE', 'nested JSON no-trade');
    const result = buildNoTradeResult_(skipped, 'XAU/USD', 'test', 'TEST', 0.0048);
    assert(result.completed && result.skipped && result.status === 'NO_TRADE' && result.qcResult === null && result.alerts.length === 0, 'no-trade is not a QC failure');
    const labels = 'TypeOrder: Buy Limit\nEntry: 4400\nStopLoss: 4390\nTP1: 4412\nTP2: 4415\nTP3: 4420\nTPMost: 4415';
    const valid = parse(labels);
    assert(valid.status === 'VALID' && valid.alerts.length === 3 && valid.alerts[0].price === 4400, 'valid single-TP label response');
    assert(parse(labels.replace('4400', '4,400.00').replace('4390', '4,390.00').replace('4412', '4,412.00')).status === 'VALID', 'thousands separators are preserved');
    assert(parse(JSON.stringify({ TypeOrder: 'Buy Limit', Entry: 4400, StopLoss: 4390, TP1: 4412 })).status === 'VALID', 'valid JSON response');
    assert(parse(labels.replace('StopLoss: 4390\n', '')).status === 'REJECTED', 'missing core price still rejected');
    assert(parse(labels.replace('StopLoss: 4390', 'StopLoss: 4405')).reason.includes('ผิดด้าน'), 'wrong-side stop has diagnostic reason');
    assert(parse(labels.replace('TP1: 4412', 'TP1: 4402')).reason.includes('RR'), 'RR protection retained');
    assert(parse(labels + '\nAnalysis: Do not use Invalid Condition if this plan passes.').status === 'VALID', 'no-trade words in analysis do not override valid type');
    ['error', 'length', 'content_filter'].forEach(finish => {
      let rejected = false;
      try { validateAIChoice_({ finish_reason: finish, message: { content: raw } }); }
      catch (error) { rejected = true; }
      assert(rejected, 'incomplete API response rejected: ' + finish);
    });
    validateAIChoice_({ finish_reason: 'stop' });
    assert(true, 'complete API response accepted');
    Logger.log('ALL ' + passed + ' PARSER/API TESTS PASSED');
  } finally {
    getCurrentPrice = originals.price;
    taproAnalysisRules_ = originals.rules;
    getSymbolSpread = originals.spread;
    formatDecimal = originals.format;
  }
}

function validateAIChoice_(choice) {
  const finish = choice && choice.finish_reason;
  if (!choice || choice.error || (finish && finish !== 'stop')) {
    throw new Error('LLM ส่งคำตอบไม่สมบูรณ์ (finish_reason=' + (finish || 'error') + ')');
  }
}


// Geometry candidates only: a bounded search, never an instruction to open a trade.
function buildEntryCandidateBook_(symbol, entryData, atr, spot, spread, trend, planningContext = null, targetContext = null) {
  const rules = taproAnalysisRules_(symbol);
  const book = { version: 'ENTRY-STRUCTURE-TARGET-20261019-v1', candidates: [], sides: {},
    search: { maxEntryDistanceATR: 3.5, zoneOffsetsATR: [0.20, 0.35, 0.55, 0.80, 1.20, 1.60], exhaustive: false },
    note: '15m structure anchors; H1 target context. When present, candidate.setupAdmissions includes supported pending Limit modes; M5 timing and future retest are not prerequisites for those plans. Geometry alone is not approval.' };
  if(typeof taproPlanQualityPolicy_==='function'&&taproPlanQualityPolicy_().enabled) {
    book.version=TAPRO_PRICE_QUALITY_VERSION;
    book.search.stopAlternatives=taproPlanQualityPolicy_().stopAlternatives;
    book.search.targetAlternatives=taproPlanQualityPolicy_().targetAlternatives;
  }
  if (!rules.isXAU || !rules.requireStructure) { book.note = 'Existing non-XAU workflow unchanged'; return book; }
  const valid = v => v !== null && v !== '' && Number.isFinite(Number(v));
  if (![atr, spot, spread].every(valid) || atr <= 0 || spot <= 0 || spread < 0) {
    book.error = 'INVALID_MARKET_INPUT'; return book;
  }
  atr = Number(atr); spot = Number(spot); spread = Number(spread);
  const formatted = String(formatDecimal(symbol, spot)).replace(/,/g, '');
  const decimals = formatted.includes('.') ? formatted.split('.')[1].length : 0;
  const factor = Math.pow(10, decimals);
  const round = v => Math.round(v * factor) / factor;
  const down = v => Math.floor(v * factor + 1e-8) / factor;
  const up = v => Math.ceil(v * factor - 1e-8) / factor;
  const m15 = (entryData || []).find(d => String(d?.timeframe || '').toLowerCase() === '15m');
  const c15 = m15?.candles || [];
  const breakout = taproBreakoutState_(c15, atr, spread, spot);
  const fvg15 = taproFvgs_(c15, 12);
  ['buy', 'sell'].forEach(side => {
    const stats = { tested: 0, geometryValid: 0, returned: 0, rejected: {}, sources: {} };
    book.sides[side] = stats;
    const reject = reason => { stats.rejected[reason] = (stats.rejected[reason] || 0) + 1; };
    // Geometry search evaluates both sides. Setup eligibility and direction are enforced in QC.
    const sign = side === 'buy' ? 1 : -1;
    const reference = taproStructureEvidence_(entryData, spot, side, atr, spread, symbol);
    if (reference.reasons.some(r => /candles|input/.test(r))) {
      reference.reasons.forEach(reject); return;
    }
    const anchors = reference.levels.filter(l => l.tf === rules.stopStructureTf &&
      l.kind === (side === 'buy' ? 'low' : 'high') &&
      Math.abs(l.price - spot) <= atr * (book.search.maxEntryDistanceATR + 2.5));
    if (!anchors.length && !reference.protection) { reject('NO_PROTECTIVE_ANCHOR_NEAR_MARKET'); return; }
    const seeds = [];
    const addSeed = (price, source, rangeAnchor = null, zone = null) => {
      if (!Number.isFinite(Number(price))) return;
      const p = round(Number(price));
      if (!(sign * (spot - p) > 0)) { reject('WRONG_LIMIT_SIDE'); return; }
      if (Math.abs(spot - p) > atr * book.search.maxEntryDistanceATR) { reject('OUTSIDE_SEARCH_DISTANCE'); return; }
      seeds.push({price:p, source, rangeAnchor, zone});
      stats.sources[source] = (stats.sources[source] || 0) + 1;
    };

    const useAnchors = anchors.length ? anchors : (reference.protection ? [reference.protection] : []);
    // Seed every supported planning zone directly. Geometric swing offsets alone
    // previously omitted valid zone entries, especially during M15 consolidation.
    (planningContext?.planning?.zones?.[side]||[]).forEach(z=>{
      const source=z.mode==='RANGE_REVERSION'?'15m-range-edge':'planned-15m-zone';
      const anchor=z.mode==='RANGE_REVERSION'?z.anchor:null;
      [.25,.5,.75].forEach(f=>addSeed(z.low+(z.high-z.low)*f,source,anchor,z));
    });
    useAnchors.forEach(anchor => book.search.zoneOffsetsATR.forEach(offset => {
      addSeed(anchor.price + sign * atr * offset, 'swing-pullback');
    }));
    if (side === 'buy' && breakout.acceptedUp && Number.isFinite(breakout.priorHigh)) {
      addSeed(breakout.priorHigh + atr * 0.05, breakout.retestUp ? 'breakout-retest' : 'breakout-wait-retest');
    }
    if (side === 'sell' && breakout.acceptedDown && Number.isFinite(breakout.priorLow)) {
      addSeed(breakout.priorLow - atr * 0.05, breakout.retestDown ? 'breakout-retest' : 'breakout-wait-retest');
    }
    fvg15.forEach(z => {
      if (side === 'buy' && z.type === 'Bullish') addSeed((z.low + z.high) / 2, '15m-fvg-retest');
      if (side === 'sell' && z.type === 'Bearish') addSeed((z.low + z.high) / 2, '15m-fvg-retest');
    });
    const unique = [];
    const seen = new Set();
    seeds.forEach(s => {
      const key = side + ':' + s.price;
      if (!seen.has(key)) { seen.add(key); unique.push(s); }
      else if(Number.isFinite(s.rangeAnchor)){
        const existing=unique.find(x=>x.price===s.price);
        existing.rangeAnchor=s.rangeAnchor;existing.source=s.source;
      }
    });
    const found = [];
    unique.forEach(seed => {
      const entry = seed.price; stats.tested++;
      const ev = taproStructureEvidence_(entryData, entry, side, atr, spread, symbol);
      if(typeof taproPlanQualityPolicy_==='function'&&taproPlanQualityPolicy_().enabled) {
        const variants=taproBuildEntryVariants_(symbol,side,seed,ev,entryData,atr,spot,spread,planningContext,down,up,targetContext);
        variants.rejected.forEach(reject);stats.geometryValid+=variants.candidates.length;
        found.push(...variants.candidates);return;
      }
      if (!ev.protection) { reject('NO_PROTECTIVE_ANCHOR_AT_ENTRY'); return; }

      if (!ev.opposing) { reject('NO_OPPOSING_TARGET'); return; }
      const protectivePrice=Number.isFinite(seed.rangeAnchor)?
        (sign>0?Math.min(ev.protection.price,seed.rangeAnchor):Math.max(ev.protection.price,seed.rangeAnchor)):ev.protection.price;
      const boundary = protectivePrice - sign * ev.stopBuffer;
      const sl = sign > 0 ? down(boundary) : up(boundary);
      const risk = sign * (entry - sl);
      if (!(risk > 0)) { reject('INVALID_RISK_GEOMETRY'); return; }
      // Use the nearest opposing structure minus its buffer, never a fixed R cap.
      const availableReward = ev.roomAfterBuffer;
      if (!(availableReward > 0)) { reject('NO_TARGET_ROOM'); return; }
      const target = entry + sign * availableReward;
      const tp1 = sign > 0 ? down(target) : up(target);
      const alerts = [{alertType:'Entry', type:side === 'buy' ? 'Buy Limit' : 'Sell Limit', price:entry},
        {alertType:'SL', price:sl}, {alertType:'TP1', price:tp1}];
      const gate = softGateCoreSetup(alerts, symbol, entryData, atr, 'daytrade', {spot, spread});
      if (!gate.ok) { gate.reasons.forEach(reject); return; }
      stats.geometryValid++;
      found.push({ side, type:alerts[0].type, entry, sl, tp1, rr:gate.metrics.rr1,
        riskATR:risk / atr, entryDistanceATR:Math.abs(spot-entry)/atr,
        protection:ev.protection, opposing:ev.opposing, source:seed.source,
        stopBuffer:ev.stopBuffer, targetBuffer:ev.targetBuffer,
        targetBasis: 'before-opposing-structure' });
    });
    if (planningContext) taproAnnotateCandidateAdmissions_({candidates:found},planningContext,symbol,trend,entryData);
    const admissible=c=>Object.values(c.setupAdmissions||{}).some(x=>x.ok)?1:0;
    const sourceRank = {'breakout-retest':0,'breakout-wait-retest':0,'15m-range-edge':1,'planned-15m-zone':1,'15m-fvg-retest':2,'swing-pullback':3};
    const qualityEnabled=typeof taproPlanQualityPolicy_==='function'&&taproPlanQualityPolicy_().enabled;
    if(!qualityEnabled)found.sort((a,b) => admissible(b)-admissible(a) || (sourceRank[a.source]??9)-(sourceRank[b.source]??9) || a.entryDistanceATR-b.entryDistanceATR || b.rr-a.rr);
    const selected=qualityEnabled?taproSelectQualityCandidates_(found,4):found.slice(0,4);
    selected.forEach((c,i) => { c.id = side.toUpperCase() + '-' + (i+1); book.candidates.push(c); stats.returned++; });
  });
  if (planningContext) taproAnnotateCandidateAdmissions_(book,planningContext,symbol,trend,entryData);
  return book;
}


// Deliberately logs counts/rejection categories, not credentials or account data.
function logEntryCandidateBook_(symbol, book) {
  L('ENTRY_SEARCH ' + JSON.stringify({symbol, version:book.version, candidates:book.candidates.length,
    admissibleCount:book.admissibleCount||0,admissionBlocks:book.admissionBlocks||{},
    sides:book.sides, search:book.search, error:book.error || null}));
}


// Read-only market-data diagnostics. Does not call the model, save alerts, or send messages.
function diagnoseEntryStructure() {
  RUN_CACHE.runId = 'DIAG-' + Date.now(); RUN_CACHE.candles.clear();
  const symbol = Analyze_Symbol[0];
  const tradeType = autoDetectTradeType(symbol);
  const tf = getAnalysisTfPack(tradeType, symbol);
  const structural = tf.s.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const confirmation = tf.c.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const entry = tf.e.map(t => getAnalysisDataCached(symbol, t)).filter(Boolean);
  const atr = getAdaptiveATR(symbol, tradeType);
  const spot = getCurrentPrice(symbol);
  const spread = getSymbolSpread(symbol);
  const trend = getPrimaryTrendBias(symbol);
  Logger.log('READ_ONLY_DIAGNOSTIC ' + JSON.stringify({symbol, tradeType, spot, atr, spread, trend}));
  ['4h','1h','15m','5m'].forEach(t => {
    const d = getAnalysisDataCached(symbol,t);
    Logger.log('DATA ' + JSON.stringify({tf:t,count:d?.candles?.length || 0,newest:d?.candles?.[0],oldest:d?.candles?.slice(-1)[0]}));
  });
  ['buy','sell'].forEach(side => {
    const ev = taproStructureEvidence_(entry, spot, side, atr, spread, symbol);
    Logger.log('STRUCTURE_AT_SPOT ' + JSON.stringify({side,protection:ev.protection,opposing:ev.opposing,stopBuffer:ev.stopBuffer,targetBuffer:ev.targetBuffer,roomAfterBuffer:ev.roomAfterBuffer,reasons:ev.reasons,levels:ev.levels}));
  });
  const ctx = taproInstitutionalContext_(symbol, structural, confirmation, entry, atr, spread, spot);
  const book = buildEntryCandidateBook_(symbol, entry, atr, spot, spread, trend, ctx);
  Logger.log('PENDING_POLICY ' + JSON.stringify({version:taproPolicy_().version,planning:ctx.planning}));
  Logger.log('CANDIDATE_BOOK ' + JSON.stringify(book));
  const results = book.candidates.map(c => {
    const alerts = [{alertType:'Entry',type:c.type,price:c.entry},{alertType:'SL',price:c.sl},{alertType:'TP1',price:c.tp1}];
    const modes=Object.keys(taproSetupRequirements_()).map(mode=>{
      const qc = debugQualityCheck(alerts,symbol,structural,confirmation,entry,atr,tradeType,{},null,mode);
      return {mode,phase:qc.metrics.setupAdmission?.phase,ok:qc.ok,score:qc.percentage,threshold:qc.threshold,
        reasons:qc.reasons,pendingReason:qc.metrics.setupAdmission?.pendingReason,zone:qc.metrics.setupAdmission?.zone};
    });
    const result={id:c.id,side:c.side,entry:c.entry,sl:c.sl,tp1:c.tp1,modes};
    Logger.log('CANDIDATE_QC ' + JSON.stringify(result));
    return result;
  });
  Logger.log('DONE: no model call, no alerts created, no messages sent.');
  return {policyVersion:taproPolicy_().version,admissibleCount:book.admissibleCount||0,candidates:results,search:book.sides};
}

// Editor diagnostic: market-data requests only; never invokes AI or publishes a signal.
function diagnosePendingLimitPlans() {
  return diagnoseEntryStructure();
}


// Isolated regression tests; mocks restored in finally. No network or alert writes.
function testEntryCandidates() {
  const original = { evidence:taproStructureEvidence_, price:getCurrentPrice,
    spread:getSymbolSpread, format:formatDecimal, data:getAnalysisDataCached };
  let passed = 0;
  const assert = (ok,label) => { if (!ok) throw new Error('FAIL: '+label); passed++; Logger.log('PASS: '+label); };
  try {
    getCurrentPrice = () => { throw new Error('TEST MUST NOT FETCH A QUOTE'); };
    getSymbolSpread = () => 0.45;
    formatDecimal = (symbol,v) => Number(v).toFixed(2);
    taproStructureEvidence_ = (data,e,side,atr,spread,symbol) => {
      const levels = [{kind:'low',price:100,tf:'15m',index:10},{kind:'high',price:120,tf:'15m',index:20}];
      const buy = side === 'buy';
      const protection=levels[buy?0:1], opposing=levels[buy?1:0];
      const stopBuffer=Math.max(atr*.15,spread*2), targetBuffer=Math.max(atr*.15,spread*3);
      return {ok:true,reasons:[],levels,protection,opposing,stopBuffer,targetBuffer,
        roomAfterBuffer:Math.abs(opposing.price-e)-targetBuffer,inspectedTfs:['5m','15m']};
    };
    const neutral={trend:'Neutral',strength:0};
    const build = trend => buildEntryCandidateBook_('XAU/USD',[],5,110,.45,trend || neutral);
    const book=build();
    assert(book.candidates.some(c=>c.side==='buy'),'Neutral evaluates buy');
    assert(book.candidates.some(c=>c.side==='sell'),'Neutral evaluates sell independently');
    assert(book.candidates.length<=8,'bounded output, maximum four per side');
    const candidateRules=taproAnalysisRules_('XAU/USD');
    assert(candidateRules.maxTp1Rr===TAPRO_BALANCED_INPUTS.maxRR && book.candidates.every(c=>taproTp1RrAllowed_(c.rr,candidateRules)),'RR minimum preserved with no fixed maximum after rounding');
    assert(book.candidates.every(c=>c.side==='buy'? c.sl< c.entry && c.entry<c.tp1 && c.entry<110 : c.tp1<c.entry && c.entry<c.sl && c.entry>110),'correct price ordering and limit side');
    assert(book.candidates.every(c=>c.side==='buy'?c.sl<=100-c.stopBuffer+1e-9:c.sl>=120+c.stopBuffer-1e-9),'stops remain outside protective swings');
    assert(book.candidates.every(c=>c.side==='buy'?c.tp1<=120-c.targetBuffer+1e-9:c.tp1>=100+c.targetBuffer-1e-9),'TP1 never crosses buffered opposition');
    assert(build({trend:'Bullish',strength:18}).candidates.some(c=>c.side==='sell'),'strong HTF does not hide reversal geometry');
    assert(build({trend:'Bearish',strength:9}).candidates.some(c=>c.side==='buy'),'moderate HTF evaluates both sides before setup validation');
    assert(buildEntryCandidateBook_('XAU/USD',[],0,110,.45,neutral).error==='INVALID_MARKET_INPUT','invalid ATR fails closed');
    assert(buildEntryCandidateBook_('EUR/USD',[],5,110,.45,neutral).candidates.length===0,'non-XAU workflow untouched');
    const evidenceMock=taproStructureEvidence_;
    taproStructureEvidence_=(...args)=>Object.assign(evidenceMock(...args),{roomAfterBuffer:.1});
    assert(build().candidates.length===0,'insufficient target room never forces a trade');
    taproStructureEvidence_=()=>({ok:false,reasons:['structure-candles-insufficient:15m'],levels:[]});
    assert(build().candidates.length===0,'missing structure data rejects both sides');
    getAnalysisDataCached=()=>({candles:Array.from({length:100},()=>({c:110}))});
    assert(analyzeTrend15m('XAU/USD').dataReady===false,'insufficient HTF is not valid Neutral');
    getAnalysisDataCached=()=>({candles:Array.from({length:240},()=>({c:110}))});
    const validNeutral=analyzeTrend15m('XAU/USD');
    assert(validNeutral.dataReady===true && validNeutral.trend==='Neutral','complete flat HTF is valid Neutral');
    Logger.log('ALL '+passed+' ENTRY CANDIDATE TESTS PASSED; no API calls, no alerts, no messages.');
  } finally {
    taproStructureEvidence_=original.evidence; getCurrentPrice=original.price;
    getSymbolSpread=original.spread; formatDecimal=original.format; getAnalysisDataCached=original.data;
  }
}
