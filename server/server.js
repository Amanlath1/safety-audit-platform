// 1. Core Imports
const path = require('path');

// 2. Load Environment Variables
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const multer = require('multer');
const csv = require('csv-parser');
const stream = require('stream');
const fs = require('fs');
const ExcelJS = require('exceljs');
const OpenAI = require('openai');
const bcrypt = require('bcrypt');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ImageRun, AlignmentType, HeadingLevel, VerticalAlign, PageOrientation } = require('docx');
const app = express();
const port = process.env.PORT || 5000;

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY, 
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve 'uploads' folder using ABSOLUTE path
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Database Connection
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

// --- MULTER CONFIGURATION ---

const storageMem = multer.memoryStorage();
const uploadCSV = multer({ storage: storageMem });

const uploadsDir = path.join(__dirname, 'uploads');
const storageDisk = multer.diskStorage({
  destination: function (req, file, cb) {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'site_image-' + uniqueSuffix + '.jpg');
  }
});
const uploadImage = multer({ storage: storageDisk });

// --- AI BRAIN (Updated to Handle Compliance Logic) ---
// REPLACE your existing runAIAnalysis function with this:

async function runAIAnalysis(obsId, rule, userObs, risk, compliance, imagePaths) {
  try {
    console.log(`🤖 AI Processing started for #${obsId}`);

    // --- CHECK 1: Ensure we aren't skipping logic inverted ---
    // If you want to process "No", ensure this condition is correct.
    if (compliance === 'Yes' || compliance === 'Compliant') {
        console.log(`✅ Observation #${obsId} is Compliant. Skipping AI analysis.`);
        const compliantData = {
            ai_observation: "Complied",
            risk_validation: "Agreed",
            remedial_action: "Complied"
        };
        await pool.query(`UPDATE observations SET ai_analysis_json = $1 WHERE obs_id = $2`, [compliantData, obsId]);
        return;
    }

    const imageContent = imagePaths.map(relativePath => {
      const fullPath = path.join(__dirname, relativePath);
      if (fs.existsSync(fullPath)) {
        const bitmap = fs.readFileSync(fullPath);
        return { 
          type: "image_url", 
          image_url: { url: `data:image/jpeg;base64,${Buffer.from(bitmap).toString('base64')}` } 
        };
      }
      return null;
    }).filter(i => i);

    if (imageContent.length === 0) {
        console.log(`⚠️ No images found for #${obsId}. Aborting AI.`);
        return;
    }

    // ... (Keep your systemPrompt definition here) ...
    const systemPrompt = `You are a Senior Fire & Life Safety Auditor with deep expertise in Indian fire safety regulations, including NBC 2016, applicable IS standards, and industry best practices for public assembly occupancies such as cinemas, multiplexes, and malls. You are physically present at the site during the audit.

	DOMAIN: "${rule.domain}"
	APPLICABLE STANDARD(S): "${rule.applicable_standards}"
	✅ AUDIT CRITERIA/QUESTION: "${rule.relevant_criteria}"

	The on-site auditor has reported the following field observation: "${userObs}"

	Risk Level assigned by the auditor: "${risk}"(Risk Scale: Desirable, Non-Critical, Critical, Ultra-Critical)
	Note: "Ultra-Critical" denotes an immediate threat to life safety, potential fire/explosion, or severe asset damage requiring urgent corrective action.

	YOUR RESPONSIBILITY:Professionally evaluate the reported observation and produce audit-grade content consistent with formal Fire Safety Audit Reports prepared for PVR INOX and similar organizations in India.

	INSTRUCTIONS FOR "ai_observation":
	1. Write strictly in first-person or passive professional audit voice, as if standing at the exact location of the hazard, but don't write standing here or according to observation directly write observation.
	2. Clearly and factually describe the non-compliance, deficiency, or unsafe condition.
	3. Use precise fire safety terminology aligned with Indian codes and audit practices.
	4. Do NOT assume conditions beyond what is stated by the on-site auditor.
	5. Do NOT explain methodology or reference how the information was obtained.
	6. Write both risk_validation and remedial_actionindividually in 1 to 2 line max.

	INSTRUCTIONS FOR "risk_validation":
	1. Validate whether the assigned risk level is appropriate.
	2. Respond only as:
   	- "Agreed"
   	- OR "Disagreed (Suggested: <Desirable / Non-Critical / Critical / Ultra-Critical>)"
	3. Risk judgment must reflect life safety impact, fire spread potential, detection/suppression failure, and evacuation risk.

	INSTRUCTIONS FOR "remedial_action":
	1. Provide clear, actionable, and technically sound corrective measures.
	2. Align recommendations with NBC 2016, relevant IS codes, and accepted industry practice in India.
	3. Focus on fire detection, fire suppression, life safety, early warning, and emergency response.
	4. Use firm, professional language suitable for statutory compliance and client submission.
	5. Avoid unnecessary verbosity; be precise and implementation-oriented.

	ABSOLUTELY FORBIDDEN TERMS:
	Do NOT use the words or phrases:
	"image", "photo", "picture", "visible", "seen", "evidence", "based on", "as shown", "appears", "seems"

	OUTPUT FORMAT:
	Return strictly valid JSON ONLY in the following structure:

	{
  	  "ai_observation": "Audit-grade observation written in professional fire safety report language.",
  	  "risk_validation": "Agreed OR Disagreed (Suggested: X)",
  	  "remedial_action": "Clear, standard-aligned corrective action written as per Indian fire safety norms."
	}

	QUALITY BENCHMARK:
	The output must be suitable for direct inclusion into a formal Fire Safety Audit Report for PVR INOX or equivalent organizations without any further editing.`;

    console.log(`⏳ Sending request to OpenAI for #${obsId}...`);

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are a Safety Auditor. Output valid JSON." },
        { role: "user", content: [
            { type: "text", text: systemPrompt },
            ...imageContent
        ]}
      ],
      response_format: { type: "json_object" },
      max_tokens: 400
    });

    // --- CRITICAL DEBUGGING ---
    const rawContent = response.choices[0].message.content;
    console.log(`🔍 OpenAI Raw Response for #${obsId}:`, rawContent);

    if (!rawContent) {
        throw new Error("OpenAI returned empty content");
    }

    const aiResult = JSON.parse(rawContent);

    // Explicitly Stringify if your DB column is TEXT, or pass object if JSONB
    // To be safe, let's log what we are sending to DB
    console.log(`💾 Attempting to save to DB for #${obsId}:`, JSON.stringify(aiResult));

    const updateRes = await pool.query(
        `UPDATE observations SET ai_analysis_json = $1 WHERE obs_id = $2`, 
        [aiResult, obsId]
    );

    // --- CHECK 2: Did the DB actually update a row? ---
    if (updateRes.rowCount === 0) {
        console.error(`❌ CRITICAL: Database reported 0 rows updated for ID #${obsId}. Does this ID exist?`);
    } else {
        console.log(`✅ AI Saved Successfully for #${obsId}. (Rows affected: ${updateRes.rowCount})`);
    }

  } catch (error) { 
    console.error("❌ AI Error:", error.message); 
    const errorData = {
      error: true,
      ai_observation: "AI Analysis Failed",
      risk_validation: "Error",
      remedial_action: `System Error: ${error.message}`
    };
    await pool.query(`UPDATE observations SET ai_analysis_json = $1 WHERE obs_id = $2`, [errorData, obsId]);
  }
}

// --- ENDPOINTS ---

app.get('/api/health', (req, res) => res.json({ status: 'Active' }));

app.get('/api/auditors', async (req, res) => {
  try {
    const result = await pool.query("SELECT user_id, username FROM users WHERE role = 'Auditor'");
    res.json(result.rows);
  } catch (e) { res.status(500).json({error: "DB Error"}); }
});

// --- POST AUDIT ---
app.post('/api/audits', uploadCSV.single('csv_file'), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) return res.status(400).json({ error: "No CSV" });
    const rawAuditorIds = JSON.parse(req.body.assigned_auditor_ids || '[]');

    await client.query('BEGIN');
    const auditRes = await client.query(
      `INSERT INTO audits (site_name, status) VALUES ($1, 'Pending') RETURNING audit_id`,
      [req.body.site_name]
    );
    const auditId = auditRes.rows[0].audit_id;
    
    if (rawAuditorIds.length > 0) {
      for (const rawId of rawAuditorIds) {
        const userId = parseInt(rawId, 10);
        if (isNaN(userId)) continue; 
        await client.query(
          `INSERT INTO audit_auditors (audit_id, user_id) VALUES ($1, $2)`,
          [auditId, userId]
        );
      }
    }
    
    const streamBuffer = new stream.PassThrough();
    streamBuffer.end(req.file.buffer);
    const rows = [];
    
    streamBuffer.pipe(csv()).on('data', d => rows.push(d)).on('end', async () => {
	for (const r of rows) {
  	  await client.query(
    	    `INSERT INTO audit_checklist_rules (audit_id, s_no, domain, relevant_criteria, applicable_standards, default_risk_category, areas) 
     	    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    	    [auditId, r.s_no, r.domain, r.relevant_criteria, r.applicable_standards, r.risk_category, r.areas] // Added r.areas
  	  );
	}

      await client.query('COMMIT');
      res.json({ message: 'Created', audit_id: auditId });
    });
  } catch (err) { 
    console.error(err);
    await client.query('ROLLBACK'); 
    res.status(500).json({ error: 'Fail' }); 
  } 
  finally { client.release(); }
});

// --- GET TASKS ---
app.get('/api/auditor/:user_id/tasks', async (req, res) => {
  const result = await pool.query(`
    SELECT a.audit_id, a.site_name, a.status, COUNT(r.rule_id) as total_rules
    FROM audits a 
    JOIN audit_auditors aa ON a.audit_id = aa.audit_id
    LEFT JOIN audit_checklist_rules r ON a.audit_id = r.audit_id
    WHERE aa.user_id = $1 
    GROUP BY a.audit_id, a.site_name, a.status 
    ORDER BY a.created_at DESC`, [req.params.user_id]);
  res.json(result.rows);
});

// --- POST OBSERVATION (Passes Compliance to AI) ---
app.post('/api/observation', uploadImage.array('site_images', 5), async (req, res) => {
  const client = await pool.connect();
  try {
    const { audit_id, rule_id, visual_observation, risk_category, compliance_status } = req.body;

    if (!visual_observation || !risk_category || !compliance_status) {
      return res.status(400).json({ error: "Observation, Risk Category, and Compliance Status are mandatory." });
    }

    const photoCountResult = await pool.query(
      "SELECT COUNT(*) FROM observation_photos op JOIN observations o ON op.obs_id = o.obs_id WHERE o.audit_id = $1 AND o.rule_id = $2", 
      [audit_id, rule_id]
    );
    const existingPhotoCount = parseInt(photoCountResult.rows[0].count);
    
    if (existingPhotoCount === 0 && (!req.files || req.files.length === 0)) {
        return res.status(400).json({ error: "At least one evidence photo is mandatory." });
    }

    await client.query('BEGIN');
    
    const obsRes = await client.query(`
      INSERT INTO observations (audit_id, rule_id, visual_observation, risk_category, compliance_status) 
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (audit_id, rule_id) DO UPDATE SET 
        visual_observation = EXCLUDED.visual_observation, 
        risk_category = EXCLUDED.risk_category,
        compliance_status = EXCLUDED.compliance_status
      RETURNING obs_id`, 
      [audit_id, rule_id, visual_observation, risk_category, compliance_status]
    );
    const obsId = obsRes.rows[0].obs_id;

    const savedPaths = [];
    for (const file of (req.files || [])) {
      const p = `uploads/${path.basename(file.path)}`;
      await client.query("INSERT INTO observation_photos (obs_id, photo_url) VALUES ($1, $2)", [obsId, p]);
      savedPaths.push(p);
    }
    await client.query('COMMIT');

    const ruleRes = await pool.query("SELECT * FROM audit_checklist_rules WHERE rule_id = $1", [rule_id]);
    const allPhotosRes = await pool.query("SELECT photo_url FROM observation_photos WHERE obs_id = $1", [obsId]);
    
    // UPDATED CALL: Passing 'compliance_status'
    runAIAnalysis(
        obsId, 
        ruleRes.rows[0], 
        visual_observation, 
        risk_category, 
        compliance_status, 
        allPhotosRes.rows.map(x => x.photo_url)
    );

    res.json({ message: 'Saved', images: savedPaths });
  } catch (err) { await client.query('ROLLBACK'); res.status(500).json({ error: 'Fail' }); } 
  finally { client.release(); }
});

// --- NEW ENDPOINT: Delete Photo ---
app.delete('/api/observation/photo', async (req, res) => {
  try {
    const { photo_url, obs_id } = req.body;
    if (!photo_url || !photo_url.includes('uploads/')) {
        return res.status(400).json({ error: "Invalid file path" });
    }

    const fullPath = path.join(__dirname, photo_url);
    await pool.query("DELETE FROM observation_photos WHERE photo_url = $1 AND obs_id = (SELECT obs_id FROM observations WHERE audit_id = $2 LIMIT 1)", [photo_url, obs_id]); // Note: Ideally pass obs_id directly. This is a failsafe.
    
    // Better logic: The frontend passes audit_id. We need to find the specific obs_id or just delete by URL. 
    // Since URLs are unique:
    await pool.query("DELETE FROM observation_photos WHERE photo_url = $1", [photo_url]);

    if (fs.existsSync(fullPath)) { fs.unlinkSync(fullPath); }
    
    res.json({ message: 'Photo deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete photo' });
  }
});

app.get('/api/audit/:audit_id/checklist', async (req, res) => {
  const result = await pool.query(`
    SELECT r.rule_id, r.s_no, r.domain, r.areas, r.relevant_criteria, r.applicable_standards, r.default_risk_category,
      o.visual_observation, o.risk_category, o.compliance_status, o.ai_analysis_json,
      (SELECT json_agg(op.photo_url) FROM observation_photos op WHERE op.obs_id = o.obs_id) as photos,
      CASE WHEN o.obs_id IS NOT NULL THEN 'completed' ELSE 'pending' END as status
    FROM audit_checklist_rules r LEFT JOIN observations o ON r.rule_id = o.rule_id
    WHERE r.audit_id = $1 ORDER BY r.s_no ASC`, [req.params.audit_id]);
  res.json(result.rows);
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const result = await pool.query("SELECT * FROM users WHERE username = $1", [username]);
    const user = result.rows[0];

    if (!user) return res.status(401).json({ error: 'User not found' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (match) {
      res.json({ success: true, user: { id: user.user_id, username: user.username, role: user.role } });
    } else {
      res.status(401).json({ error: 'Invalid credentials' });
    }
  } catch (e) { res.status(500).json({error: "Login Error"}); }
});

app.get('/api/admin/audits', async (req, res) => {
  const result = await pool.query(`
    SELECT a.audit_id, a.site_name, a.status, a.created_at, 
      string_agg(DISTINCT u1.username, ', ') as auditor_name, 
      u2.username as qe_name,
      COUNT(DISTINCT r.rule_id) as total_points, 
      COUNT(DISTINCT o.rule_id) as completed_points 
    FROM audits a
    LEFT JOIN audit_auditors aa ON a.audit_id = aa.audit_id
    LEFT JOIN users u1 ON aa.user_id = u1.user_id
    LEFT JOIN users u2 ON a.assigned_qe_id = u2.user_id
    LEFT JOIN audit_checklist_rules r ON a.audit_id = r.audit_id
    LEFT JOIN observations o ON a.audit_id = o.audit_id
    GROUP BY a.audit_id, a.site_name, a.status, a.created_at, u2.username
    ORDER BY a.created_at DESC`);
    
  const audits = result.rows.map(r => ({ 
    ...r, 
    progress_percent: r.total_points > 0 ? Math.round((r.completed_points / r.total_points) * 100) : 0 
  }));
  res.json(audits);
});

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!['Auditor', 'QE'].includes(role)) return res.status(400).json({ error: "Invalid role" });
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query("INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3)", [username, hashedPassword, role]);
    res.json({ message: 'User added' });
  } catch (err) { res.status(500).json({ error: 'Error adding user' }); }
});

app.delete('/api/auditors/:id', async (req, res) => {
  try { await pool.query("DELETE FROM users WHERE user_id = $1", [req.params.id]); res.json({ message: 'Deleted' }); }
  catch(e) { res.status(500).json({error: 'Fail'}); }
});

app.get('/api/qes', async (req, res) => {
  const result = await pool.query("SELECT user_id, username FROM users WHERE role = 'QE'");
  res.json(result.rows);
});

app.put('/api/audit/:audit_id/assign-qe', async (req, res) => {
  try {
    await pool.query("UPDATE audits SET assigned_qe_id = $1 WHERE audit_id = $2", [req.body.qe_id, req.params.audit_id]);
    res.json({ message: 'QE Assigned' });
  } catch (err) { res.status(500).json({ error: 'Failed to assign QE' }); }
});

app.post('/api/audit/:audit_id/complete', async (req, res) => {
  await pool.query("UPDATE audits SET status = 'Under Review' WHERE audit_id = $1", [req.params.audit_id]);
  res.json({ message: 'Submitted' });
});

app.get('/api/admin/audit/:audit_id', async (req, res) => {
  const auditRes = await pool.query("SELECT * FROM audits WHERE audit_id = $1", [req.params.audit_id]);
  const obsRes = await pool.query(`
    SELECT r.s_no, r.domain, r.areas, r.relevant_criteria, r.applicable_standards,
      o.visual_observation, o.risk_category, o.compliance_status, o.ai_analysis_json,
      (SELECT json_agg(op.photo_url) FROM observation_photos op WHERE op.obs_id = o.obs_id) as photos
    FROM audit_checklist_rules r LEFT JOIN observations o ON r.rule_id = o.rule_id
    WHERE r.audit_id = $1 ORDER BY r.s_no ASC`, [req.params.audit_id]);
  res.json({ audit: auditRes.rows[0], checklist: obsRes.rows });
});

// --- UPDATED WORD REPORT (10 Columns now including Area) ---
app.get('/api/report/:audit_id', async (req, res) => {
  try {
    const { audit_id } = req.params;
    
    // 1. Fetch Data (Added r.areas to SELECT)
    const auditInfo = await pool.query("SELECT * FROM audits WHERE audit_id = $1", [audit_id]);
    const obsRes = await pool.query(`
      SELECT r.s_no, r.domain, r.areas, r.relevant_criteria, r.applicable_standards,
             o.visual_observation, o.risk_category, o.compliance_status, o.ai_analysis_json,
             (SELECT json_agg(photo_url) FROM observation_photos op WHERE op.obs_id = o.obs_id) as photos
      FROM audit_checklist_rules r LEFT JOIN observations o ON r.rule_id = o.rule_id
      WHERE r.audit_id = $1 ORDER BY r.s_no ASC`, [audit_id]);

    const audit = auditInfo.rows[0];

    // 2. Build Document
    const doc = new Document({
      sections: [{
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE, 
            },
            margin: {
                top: 720, // 0.5 inch
                right: 720,
                bottom: 720,
                left: 720
            }
          },
        },
        children: [
          new Paragraph({
            text: `SAFETY AUDIT REPORT: ${audit.site_name}`,
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: `Audit ID: ${audit_id} | Date: ${new Date().toLocaleDateString()}`, break: 1 }),
            ],
            spacing: { after: 200 }
          }),

          // 3. The 10-Column Table
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              // --- HEADER ROW ---
              new TableRow({
                tableHeader: true,
                children: [
                  new TableCell({ children: [new Paragraph({ text: "Domain", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Area", bold: true, size: 16 })] }), // NEW COLUMN
                  new TableCell({ children: [new Paragraph({ text: "Criteria", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Standards", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Status", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Visual Obs", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Risk", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "AI Obs", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Action", bold: true, size: 16 })] }),
                  new TableCell({ children: [new Paragraph({ text: "Evidence", bold: true, size: 16 })] }),
                ],
              }),

              // --- DATA ROWS ---
              ...obsRes.rows.map(row => {
                const ai = row.ai_analysis_json || {};
                
                // Prepare Photos
                const photoElements = (row.photos || []).map(photoUrl => {
                  const absPath = path.join(__dirname, photoUrl);
                  if (fs.existsSync(absPath)) {
                    return new Paragraph({
                      children: [
                        new ImageRun({
                          data: fs.readFileSync(absPath),
                          transformation: { width: 80, height: 60 }, // Slightly smaller to fit 10 cols
                        })
                      ],
                      spacing: { after: 50 }
                    });
                  }
                  return null;
                }).filter(p => p !== null);

                // Define Risk Color
                let riskColor = "000000"; 
                if (row.risk_category === 'Ultra-Critical') riskColor = "800080"; 
                else if (row.risk_category === 'Critical') riskColor = "FF0000"; 
                else if (row.risk_category === 'Non-Critical') riskColor = "FFA500"; 

                // Common Text Size for Data
                const textSize = 18; // approx 9pt font

                return new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ text: row.domain || '-', size: textSize })] }),
                    new TableCell({ children: [new Paragraph({ text: row.areas || '-', size: textSize })] }), // NEW DATA
                    new TableCell({ children: [new Paragraph({ text: row.relevant_criteria || '-', size: textSize })] }),
                    new TableCell({ children: [new Paragraph({ text: row.applicable_standards || '-', size: textSize })] }),
                    new TableCell({ children: [new Paragraph({ 
                        text: row.compliance_status || '-', 
                        bold: true, 
                        size: textSize,
                        color: row.compliance_status === 'No' ? "FF0000" : "008000" 
                    })] }),
                    new TableCell({ children: [new Paragraph({ text: row.visual_observation || '-', size: textSize })] }),
                    new TableCell({ children: [new Paragraph({ 
                        text: row.risk_category || '-', 
                        bold: true, 
                        size: textSize,
                        color: riskColor 
                    })] }),
                    new TableCell({ children: [new Paragraph({ text: ai.ai_observation || '-', size: textSize })] }),
                    new TableCell({ children: [new Paragraph({
                        text: ai.remedial_action || '-',
                        size: textSize,
                        color: "C00000"
                    })] }),
                    new TableCell({ 
                        children: photoElements.length > 0 ? photoElements : [new Paragraph("-")],
                        verticalAlign: VerticalAlign.CENTER
                    }),
                  ],
                });
              }),
            ],
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename=Safety_Audit_${audit_id}.docx`);
    res.send(buffer);

  } catch (err) {
    console.error("Word Export Error:", err);
    res.status(500).send('Error generating Word report');
  }
});

app.put('/api/observation/:obs_id/ai', async (req, res) => {
  try {
    const { ai_observation, risk_validation, remedial_action } = req.body;
    const newAiData = { ai_observation, risk_validation, remedial_action };
    await pool.query("UPDATE observations SET ai_analysis_json = $1 WHERE obs_id = $2", [newAiData, req.params.obs_id]);
    res.json({ message: 'AI Updated' });
  } catch (err) { res.status(500).json({ error: 'Failed to update AI' }); }
});

app.post('/api/audit/:audit_id/approve', async (req, res) => {
  await pool.query("UPDATE audits SET status = 'Completed' WHERE audit_id = $1", [req.params.audit_id]);
  res.json({ message: 'Approved' });
});

app.post('/api/audit/:audit_id/reject', async (req, res) => {
  await pool.query("UPDATE audits SET status = 'In-Progress' WHERE audit_id = $1", [req.params.audit_id]);
  res.json({ message: 'Rejected' });
});

app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
