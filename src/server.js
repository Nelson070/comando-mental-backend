import express from 'express';
import multer from 'multer';
import cors from 'cors';
import dotenv from 'dotenv';
import { supabase } from './config/supabase.js'; 

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// 🚀 1. Limite estendido do Express para requisições com dados ou anexos
app.use(express.json({ limit: '500mb' }));
app.use(express.urlencoded({ limit: '500mb', extended: true }));
app.use(cors());

// 🚀 2. Configuração do Multer com limite de 500MB em memória para anexos leves (PDFs/Apostilas)
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 }
});

// Rota de teste na raiz para checar saúde do servidor
app.get('/', (req, res) => {
  res.send('🚀 QG do Comando Mental Rodando Padrão!');
});

// ==========================================
// 🔐 1. ROTAS DE AUTENTICAÇÃO E CADASTROS
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  const { usuario, senha } = req.body;
  
  if (!usuario || !senha) {
    return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
  }

  try {
    const { data: user, error } = await supabase
      .from('usuarios')
      .select('*')
      .eq('usuario', usuario.trim().toLowerCase())
      .single();

    if (error || !user || user.senha !== senha) {
      return res.status(401).json({ error: 'Credenciais inválidas ou recruta não encontrado.' });
    }

    return res.status(200).json({
      id: user.id,
      nome: user.nome,
      role: user.role,
      status: user.status
    });
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno no servidor de autenticação.' });
  }
});

app.post('/api/auth/cadastro-aluno', async (req, res) => {
  const { nome, usuario, senha } = req.body;

  if (!nome || !usuario || !senha) {
    return res.status(400).json({ error: 'Todos os campos são obrigatórios para o cadastro.' });
  }

  try {
    const { data: novoUsuario, error: userError } = await supabase
      .from('usuarios')
      .insert([{ 
        nome, 
        usuario: usuario.trim().toLowerCase(), 
        senha, 
        role: 'aluno', 
        status: 'Ativo' 
      }])
      .select('id, nome, usuario, status, role')
      .single();

    if (userError) {
      if (userError.code === '23505') {
        return res.status(400).json({ error: 'Este nome de usuário já está em uso por outro recruta.' });
      }
      return res.status(400).json({ error: userError.message });
    }

    const diasSemana = [
      { dia_semana: 'Segunda-feira', materia: 'A definir', meta: 'Nenhuma meta lançada.', concluida: false },
      { dia_semana: 'Terça-feira', materia: 'A definir', meta: 'Nenhuma meta lançada.', concluida: false },
      { dia_semana: 'Quarta-feira', materia: 'A definir', meta: 'Nenhuma meta lançada.', concluida: false },
      { dia_semana: 'Quinta-feira', materia: 'A definir', meta: 'Nenhuma missão lançada.', concluida: false },
      { dia_semana: 'Sexta-feira', materia: 'A definir', meta: 'Nenhuma missão lançada.', concluida: false },
      { dia_semana: 'Sábado', materia: 'A definir', meta: 'Nenhuma missão lançada.', concluida: false },
      { dia_semana: 'Domingo', materia: 'A definir', meta: 'Nenhuma missão lançada.', concluida: false }
    ];

    const cronogramaPayload = diasSemana.map(d => ({
      aluno_id: novoUsuario.id,
      dia_semana: d.dia_semana,
      materia: d.materia,
      meta: d.meta,
      concluida: d.concluida
    }));

    const { error: cronogramaError } = await supabase
      .from('cronogramas')
      .insert(cronogramaPayload);

    if (cronogramaError) {
      console.error('⚠️ Falha ao criar esqueleto inicial do cronograma:', cronogramaError.message);
    }

    return res.status(200).json(novoUsuario);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao processar cadastro do recruta.' });
  }
});

// ==========================================
// 👥 1.1. ROTAS DE GERENCIAMENTO DE ALUNOS
// ==========================================
app.get('/api/alunos', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('usuarios')
      .select('id, nome, usuario, status, role')
      .eq('role', 'aluno');

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao buscar lista de alunos.' });
  }
});

app.put('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;
  const { usuario, senha } = req.body;

  if (!usuario || !senha) {
    return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
  }

  try {
    const { data, error } = await supabase
      .from('usuarios') // Atualizando na tabela correta
      .update({ 
        usuario: usuario.trim().toLowerCase(), 
        senha 
      })
      .eq('id', id)
      .select('id, nome, usuario, status, role');

    if (error) {
      if (error.code === '23505') {
        return res.status(400).json({ error: 'Este nome de usuário já está sendo usado por outro aluno.' });
      }
      return res.status(400).json({ error: error.message });
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Aluno não encontrado.' });
    }

    return res.status(200).json(data[0]);
  } catch (err) {
    console.error('❌ Erro interno ao atualizar credenciais:', err);
    return res.status(500).json({ error: 'Erro interno ao atualizar credenciais do aluno.' });
  }
});

// 🚀 NOVA ROTA: Excluir aluno (Usuário)
app.delete('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const { error } = await supabase
      .from('usuarios')
      .delete()
      .eq('id', id);

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ success: true, message: 'Aluno removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro interno ao excluir aluno:', err);
    return res.status(500).json({ error: 'Erro interno ao excluir aluno.' });
  }
});

// ==========================================
// 📅 2. ROTAS DE METAS E CRONOGRAMAS
// ==========================================
app.get('/api/cronogramas/:alunoId', async (req, res) => {
  const { alunoId } = req.params;

  try {
    const { data, error } = await supabase
      .from('cronogramas')
      .select('*')
      .eq('aluno_id', alunoId);

    if (error) {
      console.error('❌ Erro ao buscar cronograma no Supabase:', error.message);
      return res.status(400).json({ error: error.message });
    }

    const cronogramaFormatado = (data || []).map(item => ({
      ...item,
      dia: item.dia_semana || item.dia
    }));

    return res.status(200).json(cronogramaFormatado);
  } catch (err) {
    console.error('❌ Erro interno ao buscar cronograma:', err);
    return res.status(500).json({ error: 'Erro interno ao carregar roteiro do aluno.' });
  }
});

app.put('/api/cronogramas/:alunoId/atualizar', async (req, res) => {
  const { alunoId } = req.params;
  const { dia_semana, materia, meta } = req.body;

  if (!dia_semana || !materia || !meta) {
    return res.status(400).json({ error: 'Dia da semana, matéria e meta são obrigatórios.' });
  }

  try {
    const { data, error } = await supabase
      .from('cronogramas')
      .update({ materia, meta })
      .eq('aluno_id', alunoId)
      .eq('dia_semana', dia_semana)
      .select();

    if (error) {
      console.error('❌ Erro ao atualizar meta no Supabase:', error.message);
      return res.status(400).json({ error: error.message });
    }

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Nenhum cronograma encontrado para este aluno no dia informado.' });
    }

    return res.status(200).json(data[0]);
  } catch (err) {
    console.error('❌ Erro interno ao atualizar cronograma:', err);
    return res.status(500).json({ error: 'Erro interno ao atualizar missão diária.' });
  }
});

app.put('/api/cronogramas/:alunoId/toggle', async (req, res) => {
  const { alunoId } = req.params;
  const { dia, concluida } = req.body;

  try {
    const { data, error } = await supabase
      .from('cronogramas')
      .update({ concluida })
      .eq('aluno_id', alunoId)
      .eq('dia_semana', dia)
      .select();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data[0]);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao alternar status do cronograma.' });
  }
});

// ==========================================
// 📢 3. ROTAS DO MURAL DE AVISOS
// ==========================================
app.get('/api/avisos', async (req, res) => {
  const { data, error } = await supabase
    .from('avisos')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data);
});

app.post('/api/avisos', async (req, res) => {
  const { texto, categoria, autor } = req.body;

  const { data, error } = await supabase
    .from('avisos')
    .insert([{ texto, categoria: categoria || 'Geral', autor: autor || 'Tutor' }])
    .select();

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data[0]);
});

app.delete('/api/avisos/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase
    .from('avisos')
    .delete()
    .eq('id', id);

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json({ success: true, message: 'Aviso removido do mural.' });
});

// ==========================================
// ✍️ 4. ROTAS DA BANCA DE REDAÇÕES
// ==========================================
app.get('/api/redacoes', async (req, res) => {
  const { data, error } = await supabase
    .from('redacoes')
    .select('*')
    .order('enviado_em', { ascending: false });

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data);
});

app.get('/api/redacoes/:alunoId', async (req, res) => {
  const { alunoId } = req.params;

  const { data, error } = await supabase
    .from('redacoes')
    .select('*')
    .eq('aluno_id', alunoId)
    .order('enviado_em', { ascending: false });

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data);
});

app.post('/api/redacoes', upload.single('arquivo'), async (req, res) => {
  const { alunoId, alunoNome, tema } = req.body;
  const file = req.file;

  if (!alunoId || !tema || !file) {
    return res.status(400).json({ error: 'Faltam dados obrigatórios ou o arquivo físico da redação.' });
  }

  try {
    const nomeArquivoUnico = `${alunoId}-${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`;

    const { data: storageData, error: storageError } = await supabase.storage
      .from('redacoes')
      .upload(nomeArquivoUnico, file.buffer, {
        contentType: file.mimetype,
        upsert: true
      });

    if (storageError) {
      console.error('Erro no Storage do Supabase:', storageError.message);
      return res.status(500).json({ error: 'Falha ao salvar o arquivo no storage da nuvem.' });
    }

    const { data: urlData } = supabase.storage
      .from('redacoes')
      .getPublicUrl(nomeArquivoUnico);

    const arquivoUrlPublica = urlData.publicUrl;

    const { data: novaRedacao, error: dbError } = await supabase
      .from('redacoes')
      .insert([{ 
        aluno_id: alunoId, 
        aluno_nome: alunoNome, 
        tema, 
        arquivo_url: arquivoUrlPublica, 
        status: 'Aguardando Correção' 
      }])
      .select()
      .single();

    if (dbError) return res.status(400).json({ error: dbError.message });
    
    return res.status(200).json(novaRedacao);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro interno ao processar upload da redação.' });
  }
});

app.put('/api/redacoes/:id/correcao', async (req, res) => {
  const { id } = req.params;
  const { nota, feedback } = req.body;

  const { data, error } = await supabase
    .from('redacoes')
    .update({ status: 'Corrigido', nota, feedback })
    .eq('id', id)
    .select();

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data[0]);
});

// ==========================================
// 📊 5. ROTAS DE SIMULADOS SEMANAIS & RANKING
// ==========================================
app.post('/api/simulados-semanais', async (req, res) => {
  const { titulo, link_prova } = req.body;

  if (!titulo) return res.status(400).json({ error: 'O título do simulado é obrigatório.' });

  try {
    const { data, error } = await supabase
      .from('simulados_semanais')
      .insert([{ titulo, link_prova }])
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao cadastrar simulado.' });
  }
});

app.get('/api/simulados-semanais', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('simulados_semanais')
      .select('*')
      .order('criado_em', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao buscar simulados.' });
  }
});

// 🚀 NOVA ROTA: Excluir Simulado Semanal
app.delete('/api/simulados-semanais/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const { error } = await supabase
      .from('simulados_semanais')
      .delete()
      .eq('id', id);

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ success: true, message: 'Simulado removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro interno ao excluir simulado:', err);
    return res.status(500).json({ error: 'Erro interno ao excluir simulado.' });
  }
});

app.post('/api/simulados-semanais/submeter', async (req, res) => {
  const { simulado_id, aluno_id, aluno_nome, nota, questoes_acertadas, total_questoes } = req.body;

  if (!simulado_id || !aluno_id || nota === undefined) {
    return res.status(400).json({ error: 'Faltam dados essenciais para registrar o resultado.' });
  }

  try {
    const { data, error } = await supabase
      .from('resultados_simulados')
      .upsert([{ 
        simulado_id, 
        aluno_id, 
        aluno_nome, 
        nota: parseFloat(nota), 
        questoes_acertadas, 
        total_questoes 
      }], { onConflict: 'simulado_id,aluno_id' })
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao salvar resultado do simulado.' });
  }
});

app.get('/api/simulados-semanais/:simuladoId/ranking', async (req, res) => {
  const { simuladoId } = req.params;

  try {
    const { data, error } = await supabase
      .from('resultados_simulados')
      .select('*')
      .eq('simulado_id', simuladoId)
      .order('nota', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Erro interno ao carregar ranking do simulado.' });
  }
});

// ==========================================
// 📹 6. ROTAS DE GRADE DE AULAS E CONTEÚDOS
// ==========================================
app.get('/api/conteudos', async (req, res) => {
  const { data, error } = await supabase
    .from('conteudos')
    .select('*')
    .order('modulo', { ascending: true });

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json(data);
});

app.post('/api/conteudos', upload.single('arquivo'), async (req, res) => {
  const { modulo, titulo, tipo, video_url } = req.body;
  const file = req.file;

  if (!modulo || !titulo || !tipo) {
    return res.status(400).json({ error: 'Módulo, título e tipo são obrigatórios.' });
  }

  try {
    let anexoUrlPublica = null;
    let nomeOriginalAnexo = null;

    if (file) {
      nomeOriginalAnexo = file.originalname;
      const nomeArquivoUnico = `material-${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`;

      const { data: storageData, error: storageError } = await supabase.storage
        .from('materiais')
        .upload(nomeArquivoUnico, file.buffer, {
          contentType: file.mimetype,
          upsert: true
        });

      if (storageError) {
        console.error('❌ Erro no Storage (Materiais):', storageError.message);
        return res.status(500).json({ error: `Falha no Storage: ${storageError.message}` });
      }

      const { data: urlData } = supabase.storage
        .from('materiais')
        .getPublicUrl(nomeArquivoUnico);

      anexoUrlPublica = urlData.publicUrl;
    }

    const { data: novoConteudo, error: dbError } = await supabase
      .from('conteudos')
      .insert([{ 
        modulo, 
        titulo, 
        tipo, 
        video_url: video_url || null,
        anexo_nome: nomeOriginalAnexo, 
        anexo_url: anexoUrlPublica    
      }])
      .select()
      .maybeSingle();

    if (dbError) {
      console.error('❌ Erro de inserção na tabela conteudos:', dbError.message);
      return res.status(400).json({ error: dbError.message });
    }
    
    return res.status(200).json(novoConteudo);
  } catch (err) {
    console.error('❌ Erro interno no servidor:', err);
    return res.status(500).json({ error: 'Erro interno ao publicar conteúdo.' });
  }
});

app.delete('/api/conteudos/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase
    .from('conteudos')
    .delete()
    .eq('id', id);

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json({ success: true, message: 'Conteúdo removido da grade.' });
});

// Mantém o servidor escutando ativamente
const server = app.listen(PORT, () => {
  console.log(`🚀 Servidor do Comando Mental rodando liso na porta ${PORT}`);
});

setInterval(() => {}, 3600000);

// ==========================================
// 🚨 RASTREADORES E EVENTOS DE MONITORAMENTO
// ==========================================
process.on('exit', (code) => {
  console.log(`⚠️ O processo do Node solicitou o encerramento com o código: ${code}`);
});

process.on('uncaughtException', (err) => {
  console.error('❌ Uma exceção não tratada travou o servidor:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Uma promessa rejeitada não tratada:', reason);
});

process.on('SIGTERM', () => {
  server.close(() => {
    console.log('Processo encerrado via SIGTERM.');
  });
});