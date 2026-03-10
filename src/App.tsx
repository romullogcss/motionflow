/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  Trash2, 
  ChevronRight, 
  ArrowLeft, 
  Briefcase, 
  LayoutGrid,
  Mail,
  Building2,
  Pencil,
  CheckCircle2,
  Clock,
  FileText,
  Receipt,
  Calendar,
  DollarSign,
  X,
  AlertCircle,
  TrendingUp,
  Menu,
  User,
  Download,
  Phone,
  MapPin,
  Upload,
  Globe,
  Coins,
  Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './supabase';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// --- Types ---

interface Client {
  id: string;
  nome: string;
  empresa: string;
  email: string;
  created_at: string;
}

interface Project {
  id: string;
  client_id: string;
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Finalizado';
  valor: number;
  valor_diaria?: number;
  created_at: string;
}

interface WorkDay {
  id: string;
  user_id: string;
  project_id: string;
  client_id: string;
  date: string;
  description: string;
  daily_rate: number;
  created_at: string;
}

interface EstimateService {
  id: string;
  description: string;
  value: number;
}

interface Estimate {
  id: string;
  client_id: string;
  project_id: string;
  nome: string;
  servicos: EstimateService[];
  valor_total: number;
  status: 'rascunho' | 'enviado' | 'aprovado' | 'recusado';
  created_at: string;
}

interface Invoice {
  id: string;
  client_id: string;
  quote_id?: string;
  project_id?: string;
  numero: string;
  servicos: EstimateService[];
  valor_total: number;
  data_emissao: string;
  data_vencimento: string;
  status: 'pendente' | 'pago';
  created_at: string;
}

interface Task {
  id: string;
  user_id: string;
  project_id: string;
  client_id: string;
  name: string;
  description: string;
  due_date: string;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  created_at: string;
}

interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip_code: string;
  logo_url: string;
}

type View = 'clients' | 'projects' | 'all-projects' | 'profile' | 'invoices' | 'project-details';
type ClientSubView = 'projects' | 'estimates' | 'invoices';

// --- App Component ---

export default function App() {
  // Auth State
  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [recoverSent, setRecoverSent] = useState(false);
  const [authView, setAuthView] = useState<'login' | 'signup' | 'recover'>('login');

  // App State
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [workDays, setWorkDays] = useState<WorkDay[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  
  // PDF Config State
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [selectedInvoiceForPDF, setSelectedInvoiceForPDF] = useState<Invoice | null>(null);
  const [pdfConfig, setPdfConfig] = useState<{ language: 'pt' | 'en' | 'es'; currency: 'BRL' | 'USD' | 'EUR' }>(() => {
    const saved = localStorage.getItem('motionflow_pdf_config');
    return saved ? JSON.parse(saved) : { language: 'pt', currency: 'BRL' };
  });
  const [pdfLogoBase64, setPdfLogoBase64] = useState<string | null>(null);

  // Invoices Page State
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'Todos' | 'pendente' | 'pago' | 'vencido'>('Todos');
  const [invoiceClientFilter, setInvoiceClientFilter] = useState('Todos');
  const [invoiceMonthFilter, setInvoiceMonthFilter] = useState('Todos');

  const getInvoiceStatus = (invoice: Invoice) => {
    if (invoice.status === 'pago') return 'pago';
    const dueDate = new Date(invoice.data_vencimento);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dueDate < today) return 'vencido';
    return 'pendente';
  };

  const translations = {
    pt: {
      invoice: 'INVOICE',
      issueDate: 'Data de Emissão',
      dueDate: 'Vencimento',
      description: 'Descrição',
      amount: 'Valor',
      total: 'Total',
      status: 'Status',
      subtotal: 'Subtotal',
      from: 'De:',
      to: 'Para:',
      status_pendente: 'Pendente',
      status_pago: 'Pago',
      status_vencido: 'Vencido',
      generatedBy: 'Gerado automaticamente via MotionFlow Manager'
    },
    en: {
      invoice: 'INVOICE',
      issueDate: 'Issue Date',
      dueDate: 'Due Date',
      description: 'Description',
      amount: 'Amount',
      total: 'Total',
      status: 'Status',
      subtotal: 'Subtotal',
      from: 'From:',
      to: 'To:',
      status_pendente: 'Pending',
      status_pago: 'Paid',
      status_vencido: 'Overdue',
      generatedBy: 'Automatically generated via MotionFlow Manager'
    },
    es: {
      invoice: 'FACTURA',
      issueDate: 'Fecha de Emisión',
      dueDate: 'Vencimiento',
      description: 'Descripción',
      amount: 'Importe',
      total: 'Total',
      status: 'Estado',
      subtotal: 'Subtotal',
      from: 'De:',
      to: 'Para:',
      status_pendente: 'Pendiente',
      status_pago: 'Pagado',
      status_vencido: 'Vencido',
      generatedBy: 'Generado automáticamente a través de MotionFlow Manager'
    }
  };

  const formatCurrencyPDF = (val: number, currency: 'BRL' | 'USD' | 'EUR') => {
    const formats = {
      BRL: { locale: 'pt-BR', currency: 'BRL' },
      USD: { locale: 'en-US', currency: 'USD' },
      EUR: { locale: 'de-DE', currency: 'EUR' }
    };
    const { locale, currency: currencyCode } = formats[currency];
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode }).format(val);
  };
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [currentView, setCurrentView] = useState<View>('clients');
  const [clientSubView, setClientSubView] = useState<ClientSubView>('projects');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Form States
  const [showClientForm, setShowClientForm] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showEstimateForm, setShowEstimateForm] = useState(false);
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [formSelectedClientId, setFormSelectedClientId] = useState<string>('');
  const [showInvoiceConversion, setShowInvoiceConversion] = useState<string | null>(null); // estimateId
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isInvoiceDeleteModalOpen, setIsInvoiceDeleteModalOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [isTaskDeleteModalOpen, setIsTaskDeleteModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  // Estimate Form State
  const [estimateServices, setEstimateServices] = useState<EstimateService[]>([{ id: crypto.randomUUID(), description: '', value: 0 }]);
  const [invoiceItems, setInvoiceItems] = useState<EstimateService[]>([{ id: crypto.randomUUID(), description: '', value: 0 }]);

  // Form Refs
  const projectFormRef = React.useRef<HTMLFormElement>(null);

  // Check Session on Mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchData();
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchData();
      else {
        setClients([]);
        setProjects([]);
        setEstimates([]);
        setInvoices([]);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Load Data from Supabase
  const fetchData = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    setLoading(true);
    setError(null);
    try {
      const [
        { data: clientsData, error: clientsError },
        { data: projectsData, error: projectsError },
        { data: estimatesData, error: estimatesError },
        { data: invoicesData, error: invoicesError },
        { data: workDaysData, error: workDaysError },
        { data: tasksData, error: tasksError },
        { data: profileData, error: profileError }
      ] = await Promise.all([
        supabase.from('clients').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
        supabase.from('projects').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
        supabase.from('quotes').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
        supabase.from('invoices').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
        supabase.from('work_days').select('*').eq('user_id', session.user.id).order('date', { ascending: false }),
        supabase.from('tasks').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }),
        supabase.from('profiles').select('*').eq('user_id', session.user.id).maybeSingle()
      ]);

      if (clientsError) throw clientsError;
      if (projectsError) throw projectsError;
      if (estimatesError) throw estimatesError;
      if (invoicesError) throw invoicesError;
      if (workDaysError) throw workDaysError;

      setClients(clientsData || []);
      setProjects(projectsData || []);
      setEstimates(estimatesData || []);
      setInvoices(invoicesData || []);
      setWorkDays(workDaysData || []);
      setTasks(tasksData || []);
      setProfile(profileData || null);
    } catch (err: any) {
      console.error(err);
      setError('Falha ao carregar dados do Supabase. Verifique sua conexão.');
    } finally {
      setLoading(false);
    }
  };

  // --- Auth Handlers ---

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setLoginError(error.message);
  };

  const handleSignup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const name = formData.get('name') as string;

    const { error } = await supabase.auth.signUp({ 
      email, 
      password,
      options: {
        data: { full_name: name }
      }
    });
    if (error) setLoginError(error.message);
    else alert('Cadastro realizado! Verifique seu email para confirmar a conta.');
  };

  const handleRecover = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) alert(error.message);
    else {
      setRecoverSent(true);
      setTimeout(() => setRecoverSent(false), 5000);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const updateProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const profileData = {
      full_name: formData.get('full_name') as string,
      email: formData.get('email') as string,
      phone: formData.get('phone') as string,
      address: formData.get('address') as string,
      city: formData.get('city') as string,
      state: formData.get('state') as string,
      zip_code: formData.get('zip_code') as string,
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('profiles').upsert(profileData, { onConflict: 'user_id' }).select();
    if (error) {
      setNotification({ message: 'Erro ao salvar perfil. Tente novamente.', type: 'error' });
    } else {
      setProfile(data[0]);
      setNotification({ message: 'Perfil atualizado com sucesso!', type: 'success' });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Local preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setLogoPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    const fileExt = file.name.split('.').pop();
    const fileName = `${session.user.id}-${Math.random()}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage.from('logos').upload(filePath, file);

    if (uploadError) {
      setNotification({ message: 'Erro ao fazer upload da logo: ' + uploadError.message, type: 'error' });
      return;
    }

    const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(filePath);

    const { error: updateError } = await supabase.from('profiles').upsert({ 
      user_id: session.user.id,
      logo_url: publicUrl 
    }, { onConflict: 'user_id' });

    if (updateError) {
      setNotification({ message: 'Erro ao atualizar logo no perfil: ' + updateError.message, type: 'error' });
    } else {
      setProfile(prev => prev ? { ...prev, logo_url: publicUrl } : { logo_url: publicUrl } as any);
      setNotification({ message: 'Logo atualizada!', type: 'success' });
    }
  };

  const getInitials = (name: string) => {
    if (!name) return '??';
    return name
      .split(' ')
      .filter(Boolean)
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const generatePDF = (invoice: Invoice) => {
    setSelectedInvoiceForPDF(invoice);
    setIsConfigModalOpen(true);
  };

  const executePDFGeneration = async () => {
    if (!selectedInvoiceForPDF) return;
    
    // Save config to localStorage
    localStorage.setItem('motionflow_pdf_config', JSON.stringify(pdfConfig));
    
    // Convert logo to base64 for PDF
    if (profile?.logo_url) {
      console.log('Logo URL for PDF:', profile.logo_url);
      try {
        const response = await fetch(profile.logo_url);
        const blob = await response.blob();
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        setPdfLogoBase64(base64);
        // Wait for state to update and template to re-render
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (err) {
        console.error('Error converting logo to base64:', err);
        setNotification({ message: 'Logo não carregado — PDF gerado sem imagem', type: 'error' });
        setPdfLogoBase64(null);
        // Wait a bit even on error to ensure fallback is rendered
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    } else {
      setPdfLogoBase64(null);
    }
    
    const element = document.getElementById(`invoice-pdf-${selectedInvoiceForPDF.id}`);
    if (!element) return;

    // Temporarily show the element if it's hidden or ensure it's rendered correctly
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#09090b'
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgProps = pdf.getImageProperties(imgData);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    const client = clients.find(c => c.id === selectedInvoiceForPDF.client_id);
    pdf.save(`invoice-${selectedInvoiceForPDF.numero}-${client?.nome || 'cliente'}.pdf`);
    
    setIsConfigModalOpen(false);
    setSelectedInvoiceForPDF(null);
    setPdfLogoBase64(null);
  };

  // --- Handlers ---

  const addClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const clientData = {
      nome: formData.get('name') as string,
      empresa: formData.get('company') as string,
      email: formData.get('email') as string,
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('clients').insert(clientData).select();
    if (error) alert('Erro ao adicionar cliente: ' + error.message);
    else {
      setClients(prev => [data[0], ...prev]);
      setShowClientForm(false);
      form.reset();
    }
  };

  const deleteClient = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este cliente e todos os seus dados (projetos, orçamentos, invoices)?')) {
      const { error } = await supabase.from('clients').delete().eq('id', id);
      if (error) alert('Erro ao excluir cliente: ' + error.message);
      else {
        setClients(prev => prev.filter(c => c.id !== id));
        setProjects(prev => prev.filter(p => p.client_id !== id));
        setEstimates(prev => prev.filter(e => e.client_id !== id));
        setInvoices(prev => prev.filter(i => i.client_id !== id));
        if (selectedClientId === id) {
          setCurrentView('clients');
          setSelectedClientId(null);
        }
      }
    }
  };

  const addProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const clientId = (formData.get('clientId') as string) || selectedClientId;
    
    if (!clientId) return;
    
    const projectData = {
      nome: formData.get('name') as string,
      descricao: formData.get('description') as string,
      status: formData.get('status') as 'Ativo' | 'Finalizado',
      valor: Number(formData.get('value')),
      valor_diaria: Number(formData.get('dailyRate')),
      client_id: clientId,
      user_id: session.user.id
    };

    if (editingProjectId) {
      const { data, error } = await supabase.from('projects').update(projectData).eq('id', editingProjectId).select();
      if (error) alert('Erro ao salvar projeto: ' + error.message);
      else {
        setProjects(prev => prev.map(p => p.id === editingProjectId ? data[0] : p));
        setEditingProjectId(null);
        setShowProjectForm(false);
      }
    } else {
      const { data, error } = await supabase.from('projects').insert(projectData).select();
      if (error) alert('Erro ao salvar projeto: ' + error.message);
      else {
        setProjects(prev => [data[0], ...prev]);
        setShowProjectForm(false);
      }
    }
  };

  const editProject = (project: Project) => {
    setEditingProjectId(project.id);
    setShowProjectForm(true);
    setTimeout(() => {
      if (projectFormRef.current) {
        const form = projectFormRef.current;
        (form.elements.namedItem('name') as HTMLInputElement).value = project.nome;
        (form.elements.namedItem('status') as HTMLSelectElement).value = project.status;
        (form.elements.namedItem('description') as HTMLTextAreaElement).value = project.descricao;
        (form.elements.namedItem('value') as HTMLInputElement).value = project.valor.toString();
        (form.elements.namedItem('dailyRate') as HTMLInputElement).value = (project.valor_diaria || 0).toString();
        
        const clientIdSelect = form.elements.namedItem('clientId') as HTMLSelectElement;
        if (clientIdSelect) clientIdSelect.value = project.client_id;
      }
    }, 0);
  };

  const deleteProject = (project: Project, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setProjectToDelete(project);
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteProject = async () => {
    if (!projectToDelete) return;
    
    setLoading(true);
    const { error } = await supabase.from('projects').delete().eq('id', projectToDelete.id);
    setLoading(false);
    
    if (error) {
      setNotification({ message: 'Erro ao excluir projeto: ' + error.message, type: 'error' });
    } else {
      setProjects(prev => prev.filter(p => p.id !== projectToDelete.id));
      setNotification({ message: 'Projeto excluído com sucesso', type: 'success' });
      setIsDeleteModalOpen(false);
      setProjectToDelete(null);
    }
  };

  // --- Task Handlers ---

  const addTask = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    
    const project = projects.find(p => p.id === selectedProjectId);
    if (!project) return;

    const formData = new FormData(e.currentTarget);
    const newTask = {
      user_id: session?.user.id,
      project_id: selectedProjectId,
      client_id: project.client_id,
      name: formData.get('name') as string,
      description: formData.get('description') as string,
      due_date: formData.get('due_date') as string || null,
      priority: formData.get('priority') as Task['priority'],
      completed: false
    };

    const { data, error } = await supabase.from('tasks').insert([newTask]).select();
    if (error) {
      setNotification({ message: 'Erro ao adicionar tarefa: ' + error.message, type: 'error' });
    } else {
      setTasks([data[0], ...tasks]);
      setNotification({ message: 'Tarefa adicionada com sucesso!', type: 'success' });
      (e.target as HTMLFormElement).reset();
    }
  };

  const toggleTaskCompletion = async (task: Task) => {
    const { error } = await supabase
      .from('tasks')
      .update({ completed: !task.completed })
      .eq('id', task.id);

    if (error) {
      setNotification({ message: 'Erro ao atualizar tarefa: ' + error.message, type: 'error' });
    } else {
      setTasks(tasks.map(t => t.id === task.id ? { ...t, completed: !t.completed } : t));
    }
  };

  const deleteTask = (task: Task) => {
    setTaskToDelete(task);
    setIsTaskDeleteModalOpen(true);
  };

  const confirmDeleteTask = async () => {
    if (!taskToDelete) return;

    const { error } = await supabase.from('tasks').delete().eq('id', taskToDelete.id);
    if (error) {
      setNotification({ message: 'Erro ao excluir tarefa: ' + error.message, type: 'error' });
    } else {
      setTasks(tasks.filter(t => t.id !== taskToDelete.id));
      setNotification({ message: 'Tarefa excluída com sucesso', type: 'success' });
      setIsTaskDeleteModalOpen(false);
      setTaskToDelete(null);
    }
  };

  // --- Estimate Handlers ---

  const addEstimateService = () => {
    setEstimateServices([...estimateServices, { id: crypto.randomUUID(), description: '', value: 0 }]);
  };

  const removeEstimateService = (id: string) => {
    if (estimateServices.length > 1) {
      setEstimateServices(estimateServices.filter(s => s.id !== id));
    }
  };

  const updateEstimateService = (id: string, field: keyof EstimateService, value: string | number) => {
    setEstimateServices(estimateServices.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const addEstimate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedClientId) return;
    const formData = new FormData(e.currentTarget);
    const total = estimateServices.reduce((acc, s) => acc + s.value, 0);
    
    const estimateData = {
      client_id: selectedClientId,
      project_id: formData.get('projectId') as string,
      nome: formData.get('name') as string,
      servicos: estimateServices,
      valor_total: total,
      status: formData.get('status') as Estimate['status'],
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('quotes').insert(estimateData).select();
    if (error) alert('Erro ao salvar orçamento: ' + error.message);
    else {
      setEstimates(prev => [data[0], ...prev]);
      setShowEstimateForm(false);
      setEstimateServices([{ id: crypto.randomUUID(), description: '', value: 0 }]);
    }
  };

  const deleteEstimate = async (id: string) => {
    if (confirm('Excluir este orçamento?')) {
      const { error } = await supabase.from('quotes').delete().eq('id', id);
      if (error) alert('Erro ao excluir orçamento: ' + error.message);
      else setEstimates(prev => prev.filter(e => e.id !== id));
    }
  };

  const updateEstimateStatus = async (id: string, status: Estimate['status']) => {
    const { data, error } = await supabase.from('quotes').update({ status }).eq('id', id).select();
    if (error) alert('Erro ao atualizar status: ' + error.message);
    else setEstimates(prev => prev.map(e => e.id === id ? data[0] : e));
  };

  // --- Invoice Handlers ---

  const convertToInvoice = async (estimate: Estimate, dueDate: string) => {
    const nextNumber = (invoices.length + 1).toString().padStart(3, '0');
    const invoiceData = {
      client_id: estimate.client_id,
      quote_id: estimate.id,
      numero: `#${nextNumber}`,
      servicos: estimate.servicos,
      valor_total: estimate.valor_total,
      data_emissao: new Date().toISOString(),
      data_vencimento: new Date(dueDate).toISOString(),
      status: 'pendente',
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('invoices').insert(invoiceData).select();
    if (error) alert('Erro ao converter para invoice: ' + error.message);
    else {
      setInvoices(prev => [data[0], ...prev]);
      setShowInvoiceConversion(null);
      setClientSubView('invoices');
    }
  };

  const deleteInvoice = (invoice: Invoice) => {
    setInvoiceToDelete(invoice);
    setIsInvoiceDeleteModalOpen(true);
  };

  const confirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;

    setLoading(true);
    const { error } = await supabase.from('invoices').delete().eq('id', invoiceToDelete.id);
    setLoading(false);

    if (error) {
      setNotification({ message: 'Erro ao excluir invoice: ' + error.message, type: 'error' });
    } else {
      setInvoices(prev => prev.filter(i => i.id !== invoiceToDelete.id));
      setNotification({ message: 'Invoice excluída com sucesso', type: 'success' });
      setIsInvoiceDeleteModalOpen(false);
      setInvoiceToDelete(null);
    }
  };

  const markInvoiceAsPaid = async (invoice: Invoice) => {
    const { data, error } = await supabase.from('invoices').update({ status: 'pago' }).eq('id', invoice.id).select();
    if (error) alert('Erro ao marcar como pago: ' + error.message);
    else {
      setInvoices(prev => prev.map(i => i.id === invoice.id ? data[0] : i));
    }
  };

  const addInvoiceItem = () => {
    setInvoiceItems([...invoiceItems, { id: crypto.randomUUID(), description: '', value: 0 }]);
  };

  const removeInvoiceItem = (id: string) => {
    if (invoiceItems.length > 1) {
      setInvoiceItems(invoiceItems.filter(s => s.id !== id));
    }
  };

  const updateInvoiceItem = (id: string, field: keyof EstimateService, value: string | number) => {
    setInvoiceItems(invoiceItems.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const addWorkDay = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const project = projects.find(p => p.id === selectedProjectId);
    if (!project) return;

    const workDayData = {
      project_id: selectedProjectId,
      client_id: project.client_id,
      date: formData.get('date') as string,
      description: formData.get('description') as string,
      daily_rate: project.valor_diaria || 0,
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('work_days').insert(workDayData).select();
    if (error) alert('Erro ao registrar diária: ' + error.message);
    else {
      setWorkDays(prev => [data[0], ...prev]);
      form.reset();
    }
  };

  const deleteWorkDay = async (id: string) => {
    if (confirm('Excluir esta diária?')) {
      const { error } = await supabase.from('work_days').delete().eq('id', id);
      if (error) alert('Erro ao excluir diária: ' + error.message);
      else setWorkDays(prev => prev.filter(d => d.id !== id));
    }
  };

  const generateInvoiceFromWorkDays = (project: Project, days: WorkDay[]) => {
    setFormSelectedClientId(project.client_id);
    const items = days.map(d => ({
      id: crypto.randomUUID(),
      description: `Diária - ${new Date(d.date).toLocaleDateString()} - ${d.description}`,
      value: d.daily_rate
    }));
    setInvoiceItems(items);
    setCurrentView('invoices');
    setShowInvoiceForm(true);
    setTimeout(() => {
      const projectSelect = document.getElementsByName('projectId')[0] as HTMLSelectElement;
      if (projectSelect) projectSelect.value = project.id;
    }, 100);
  };

  const addManualInvoice = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const clientId = formData.get('clientId') as string;
    const projectId = formData.get('projectId') as string;
    const numero = formData.get('numero') as string;
    const dataEmissao = formData.get('dataEmissao') as string;
    const dataVencimento = formData.get('dataVencimento') as string;
    
    const total = invoiceItems.reduce((acc, s) => acc + s.value, 0);
    
    if (!clientId || !projectId || invoiceItems.some(item => !item.description || item.value <= 0)) {
        setNotification({ message: 'Preencha todos os campos obrigatórios e adicione pelo menos um item válido.', type: 'error' });
        return;
    }

    const invoiceData = {
      client_id: clientId,
      project_id: projectId,
      numero: numero,
      servicos: invoiceItems,
      valor_total: total,
      data_emissao: new Date(dataEmissao).toISOString(),
      data_vencimento: new Date(dataVencimento).toISOString(),
      status: 'pendente',
      user_id: session.user.id
    };

    const { data, error } = await supabase.from('invoices').insert(invoiceData).select();
    if (error) {
        setNotification({ message: 'Erro ao criar invoice: ' + error.message, type: 'error' });
    } else {
      setInvoices(prev => [data[0], ...prev]);
      setShowInvoiceForm(false);
      setInvoiceItems([{ id: crypto.randomUUID(), description: '', value: 0 }]);
      setNotification({ message: 'Invoice criada com sucesso!', type: 'success' });
    }
  };

  const selectedClient = clients.find(c => c.id === selectedClientId);
  const clientProjects = projects.filter(p => p.client_id === selectedClientId);
  const clientEstimates = estimates.filter(e => e.client_id === selectedClientId);
  const clientInvoices = invoices.filter(i => i.client_id === selectedClientId);

  // --- Render Helpers ---

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="flex items-center gap-3 mb-12 justify-center">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <LayoutGrid className="w-6 h-6 text-zinc-950" />
            </div>
            <span className="font-bold text-2xl tracking-tight">MotionFlow</span>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl">
            {authView === 'login' && (
              <>
                <h1 className="text-2xl font-bold mb-2">Bem-vindo de volta</h1>
                <p className="text-zinc-500 mb-8 text-sm">Acesse sua conta para gerenciar seus projetos.</p>

                <form onSubmit={handleLogin} className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Email</label>
                    <input 
                      required 
                      type="email" 
                      name="email" 
                      placeholder="seu@email.com" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Senha</label>
                      <button 
                        type="button" 
                        onClick={() => setAuthView('recover')}
                        className="text-xs text-emerald-500 hover:text-emerald-400 font-bold"
                      >
                        Esqueceu a senha?
                      </button>
                    </div>
                    <input 
                      required 
                      type="password" 
                      name="password" 
                      placeholder="••••••••" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>

                  {loginError && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-xs p-3 rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      {loginError}
                    </div>
                  )}

                  <button 
                    type="submit" 
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-emerald-600/20"
                  >
                    Entrar
                  </button>
                </form>

                <div className="mt-8 text-center">
                  <p className="text-zinc-500 text-sm">
                    Não tem uma conta?{' '}
                    <button 
                      onClick={() => setAuthView('signup')}
                      className="text-emerald-500 hover:text-emerald-400 font-bold"
                    >
                      Criar conta
                    </button>
                  </p>
                </div>
              </>
            )}

            {authView === 'signup' && (
              <>
                <h1 className="text-2xl font-bold mb-2">Criar sua conta</h1>
                <p className="text-zinc-500 mb-8 text-sm">Junte-se ao MotionFlow e organize seu fluxo.</p>

                <form onSubmit={handleSignup} className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome Completo</label>
                    <input 
                      required 
                      type="text" 
                      name="name" 
                      placeholder="Seu Nome" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Email</label>
                    <input 
                      required 
                      type="email" 
                      name="email" 
                      placeholder="seu@email.com" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Senha</label>
                    <input 
                      required 
                      type="password" 
                      name="password" 
                      placeholder="Mínimo 6 caracteres" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>

                  {loginError && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-xs p-3 rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      {loginError}
                    </div>
                  )}

                  <button 
                    type="submit" 
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-emerald-600/20"
                  >
                    Cadastrar
                  </button>
                </form>

                <div className="mt-8 text-center">
                  <p className="text-zinc-500 text-sm">
                    Já tem uma conta?{' '}
                    <button 
                      onClick={() => setAuthView('login')}
                      className="text-emerald-500 hover:text-emerald-400 font-bold"
                    >
                      Fazer login
                    </button>
                  </p>
                </div>
              </>
            )}

            {authView === 'recover' && (
              <>
                <h1 className="text-2xl font-bold mb-2">Recuperar senha</h1>
                <p className="text-zinc-500 mb-8 text-sm">Enviaremos um link de recuperação para seu email.</p>

                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    const email = new FormData(e.currentTarget).get('email') as string;
                    handleRecover(email);
                  }} 
                  className="space-y-6"
                >
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Email</label>
                    <input 
                      required 
                      type="email" 
                      name="email" 
                      placeholder="seu@email.com" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                    />
                  </div>

                  {recoverSent && (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs p-3 rounded-lg flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      Email de recuperação enviado!
                    </div>
                  )}

                  <button 
                    type="submit" 
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-emerald-600/20"
                  >
                    Enviar Link
                  </button>
                </form>

                <div className="mt-8 text-center">
                  <button 
                    onClick={() => setAuthView('login')}
                    className="text-zinc-500 hover:text-white text-sm font-medium transition-colors"
                  >
                    ← Voltar para login
                  </button>
                </div>
              </>
            )}
          </div>
          
          <p className="text-center text-zinc-600 text-xs mt-8">
            MotionFlow Manager © 2024 — Sistema Multi-usuário
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Sidebar / Header Navigation */}
      <nav className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <LayoutGrid className="w-5 h-5 text-zinc-950" />
            </div>
            <span className="font-bold text-xl tracking-tight">MotionFlow</span>
          </div>
          
          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <button 
              onClick={() => setCurrentView('clients')}
              className={`hover:text-white transition-colors ${currentView === 'clients' ? 'text-white' : ''}`}
            >
              Clientes
            </button>
            <button 
              onClick={() => setCurrentView('all-projects')}
              className={`hover:text-white transition-colors ${currentView === 'all-projects' ? 'text-white' : ''}`}
            >
              Projetos
            </button>
            <button 
              onClick={() => setCurrentView('invoices')}
              className={`hover:text-white transition-colors ${currentView === 'invoices' ? 'text-white' : ''}`}
            >
              Invoices
            </button>
            <button 
              onClick={() => setCurrentView('profile')}
              className={`hover:text-white transition-colors ${currentView === 'profile' ? 'text-white' : ''}`}
            >
              Perfil
            </button>
            <div className="w-px h-4 bg-zinc-800" />
            <button 
              onClick={handleLogout}
              className="text-zinc-500 hover:text-red-400 transition-colors flex items-center gap-2"
            >
              Sair
            </button>
          </div>

          {/* Mobile Menu Button */}
          <button 
            className="md:hidden p-2 text-zinc-400 hover:text-white transition-colors"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden border-t border-zinc-800 bg-zinc-900 overflow-hidden"
            >
              <div className="flex flex-col p-4 gap-2">
                <button 
                  onClick={() => { setCurrentView('clients'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${currentView === 'clients' ? 'bg-emerald-500/10 text-emerald-500' : 'text-zinc-400 hover:bg-zinc-800'}`}
                >
                  <Users className="w-5 h-5" />
                  Clientes
                </button>
                <button 
                  onClick={() => { setCurrentView('all-projects'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${currentView === 'all-projects' ? 'bg-emerald-500/10 text-emerald-500' : 'text-zinc-400 hover:bg-zinc-800'}`}
                >
                  <Briefcase className="w-5 h-5" />
                  Projetos
                </button>
                <button 
                  onClick={() => { setCurrentView('invoices'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${currentView === 'invoices' ? 'bg-emerald-500/10 text-emerald-500' : 'text-zinc-400 hover:bg-zinc-800'}`}
                >
                  <FileText className="w-5 h-5" />
                  Invoices
                </button>
                <button 
                  onClick={() => { setCurrentView('profile'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${currentView === 'profile' ? 'bg-emerald-500/10 text-emerald-500' : 'text-zinc-400 hover:bg-zinc-800'}`}
                >
                  <User className="w-5 h-5" />
                  Perfil
                </button>
                <div className="h-px bg-zinc-800 my-2" />
                <button 
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-400/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                  Sair
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-40 gap-4">
            <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
            <p className="text-zinc-500 font-medium animate-pulse">Conectando ao Supabase...</p>
          </div>
        ) : error ? (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-8 text-center max-w-md mx-auto">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-red-500 mb-2">Erro de Conexão</h2>
            <p className="text-zinc-400 mb-6">{error}</p>
            <button 
              onClick={() => fetchData()}
              className="bg-red-500 hover:bg-red-400 text-white px-6 py-2 rounded-lg font-bold transition-all"
            >
              Tentar Novamente
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {currentView === 'clients' && (
            <motion.div
              key="clients-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h1 className="text-3xl font-bold">Clientes</h1>
                  <p className="text-zinc-500 mt-1">Gerencie sua base de contatos e empresas.</p>
                </div>
                <button 
                  onClick={() => setShowClientForm(!showClientForm)}
                  className="bg-zinc-100 text-zinc-950 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 hover:bg-white transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  Novo Cliente
                </button>
              </div>

              {showClientForm && (
                <motion.form 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  onSubmit={addClient}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-10 grid grid-cols-1 md:grid-cols-3 gap-4 overflow-hidden"
                >
                  <div className="space-y-1">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome</label>
                    <input required name="name" placeholder="Ex: João Silva" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Empresa</label>
                    <input required name="company" placeholder="Ex: Studio XYZ" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">E-mail</label>
                    <input required type="email" name="email" placeholder="contato@empresa.com" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                  </div>
                  <div className="md:col-span-3 flex justify-end gap-3 mt-2">
                    <button type="button" onClick={() => setShowClientForm(false)} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                    <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">Salvar Cliente</button>
                  </div>
                </motion.form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {clients.length === 0 ? (
                  <div className="col-span-full py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                    <Users className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                    <p className="text-zinc-500">Nenhum cliente cadastrado ainda.</p>
                  </div>
                ) : (
                  clients.map(client => (
                    <motion.div 
                      layout
                      key={client.id}
                      className="group bg-zinc-900 border border-zinc-800 rounded-2xl p-6 hover:border-zinc-700 transition-all cursor-pointer relative"
                      onClick={() => {
                        setSelectedClientId(client.id);
                        setClientSubView('projects');
                        setCurrentView('projects');
                      }}
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center text-emerald-500 font-bold text-xl">
                          {client.nome.charAt(0)}
                        </div>
                        <button 
                          onClick={(e) => { e.stopPropagation(); deleteClient(client.id); }}
                          className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      
                      <h3 className="text-lg font-bold leading-tight">{client.nome}</h3>
                      <div className="flex items-center gap-2 text-zinc-500 text-sm mt-1">
                        <Building2 className="w-3 h-3" />
                        <span>{client.empresa}</span>
                      </div>
                      
                      <div className="mt-6 pt-6 border-t border-zinc-800 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          <Briefcase className="w-3 h-3" />
                          <span>{projects.filter(p => p.client_id === client.id).length} projetos</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-emerald-500 transition-colors" />
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {currentView === 'all-projects' && (
            <motion.div
              key="all-projects-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h1 className="text-3xl font-bold">Todos os Projetos</h1>
                  <p className="text-zinc-500 mt-1">Visão geral de todos os trabalhos em andamento.</p>
                </div>
                <button 
                  onClick={() => {
                    setEditingProjectId(null);
                    setShowProjectForm(!showProjectForm);
                  }}
                  className="bg-zinc-100 text-zinc-950 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 hover:bg-white transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  Novo Projeto
                </button>
              </div>

              {showProjectForm && (
                <motion.form 
                  ref={projectFormRef}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  onSubmit={addProject}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-10 overflow-hidden"
                >
                  <h3 className="text-lg font-bold mb-6">{editingProjectId ? 'Editar Projeto' : 'Novo Projeto'}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-1">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Cliente</label>
                      <select required name="clientId" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                        <option value="">Selecione um cliente...</option>
                        {clients.map(c => (
                          <option key={c.id} value={c.id}>{c.nome} ({c.empresa})</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome do Projeto</label>
                      <input required name="name" placeholder="Ex: Intro 3D para YouTube" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Status</label>
                      <select name="status" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                        <option value="Ativo">Ativo</option>
                        <option value="Finalizado">Finalizado</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Valor (R$)</label>
                      <input required type="number" step="0.01" name="value" placeholder="0,00" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Valor da Diária (R$)</label>
                      <input type="number" step="0.01" name="dailyRate" placeholder="0,00" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Descrição</label>
                      <textarea name="description" rows={3} placeholder="Detalhes do projeto..." className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 mt-8">
                    <button type="button" onClick={() => { setShowProjectForm(false); setEditingProjectId(null); }} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                    <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">
                      {editingProjectId ? 'Salvar Alterações' : 'Criar Projeto'}
                    </button>
                  </div>
                </motion.form>
              )}

              <div className="grid grid-cols-1 gap-4">
                {projects.length === 0 ? (
                  <div className="py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                    <Briefcase className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                    <p className="text-zinc-500">Nenhum projeto cadastrado.</p>
                  </div>
                ) : (
                  projects.map(project => {
                    const client = clients.find(c => c.id === project.client_id);
                    const projectWorkDays = workDays.filter(wd => wd.project_id === project.id);
                    const totalDays = projectWorkDays.length;
                    const totalWorkValue = projectWorkDays.reduce((acc, wd) => acc + (Number(wd.daily_rate) || 0), 0);
                    
                    return (
                      <motion.div 
                        layout
                        key={project.id}
                        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-zinc-700 transition-all"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-1">
                            <h3 className="text-lg font-bold">{project.nome}</h3>
                            <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full font-bold ${
                              project.status === 'Ativo' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-zinc-800 text-zinc-500'
                            }`}>
                              {project.status}
                            </span>
                          </div>
                          <p className="text-zinc-400 text-xs mb-1">Cliente: {client?.nome || 'N/A'} ({client?.empresa || 'N/A'})</p>
                          <p className="text-zinc-500 text-sm line-clamp-1 mb-4">{project.descricao || 'Sem descrição.'}</p>
                          
                          <div className="flex flex-wrap items-center gap-6">
                            <div className="flex items-center gap-2 text-zinc-400">
                              <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center">
                                <Calendar className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-wider font-bold text-zinc-600">Dias</p>
                                <p className="text-sm font-mono font-bold">{totalDays}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 text-emerald-500">
                              <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center">
                                <TrendingUp className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-wider font-bold text-emerald-500/50">Total Diárias</p>
                                <p className="text-sm font-mono font-bold">{formatCurrency(totalWorkValue)}</p>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-8">
                          <div className="text-right">
                            <p className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Valor</p>
                            <p className="text-xl font-mono font-bold text-emerald-400">{formatCurrency(project.valor)}</p>
                          </div>
                          
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => {
                                  setSelectedProjectId(project.id);
                                  setCurrentView('project-details');
                                }}
                                className="p-2 text-zinc-600 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-all"
                                title="Ver Detalhes"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => editProject(project)}
                                className="p-2 text-zinc-600 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-all"
                                title="Editar Projeto"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={(e) => deleteProject(project, e)}
                                className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                title="Excluir Projeto"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}

          {currentView === 'projects' && (
            <motion.div
              key="projects-view"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="flex items-center gap-4 mb-8">
                <button 
                  onClick={() => setCurrentView('clients')}
                  className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="text-3xl font-bold">{selectedClient?.nome}</h1>
                  <p className="text-zinc-500 flex items-center gap-2">
                    <Mail className="w-3 h-3" /> {selectedClient?.email}
                  </p>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-2 border-b border-zinc-800 mb-8">
                <button 
                  onClick={() => setClientSubView('projects')}
                  className={`px-4 py-2 text-sm font-medium transition-colors relative ${clientSubView === 'projects' ? 'text-emerald-500' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  Projetos
                  {clientSubView === 'projects' && <motion.div layoutId="tab-indicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500" />}
                </button>
                <button 
                  onClick={() => setClientSubView('estimates')}
                  className={`px-4 py-2 text-sm font-medium transition-colors relative ${clientSubView === 'estimates' ? 'text-emerald-500' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  Orçamentos
                  {clientSubView === 'estimates' && <motion.div layoutId="tab-indicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500" />}
                </button>
                <button 
                  onClick={() => setClientSubView('invoices')}
                  className={`px-4 py-2 text-sm font-medium transition-colors relative ${clientSubView === 'invoices' ? 'text-emerald-500' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  Invoices
                  {clientSubView === 'invoices' && <motion.div layoutId="tab-indicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500" />}
                </button>
              </div>

              {clientSubView === 'projects' && (
                <>
                  <div className="flex items-center justify-between mb-8">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <Briefcase className="w-5 h-5 text-emerald-500" />
                      Projetos
                    </h2>
                    <button 
                      onClick={() => {
                        setEditingProjectId(null);
                        setShowProjectForm(!showProjectForm);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                      Novo Projeto
                    </button>
                  </div>

                  {showProjectForm && (
                    <motion.form 
                      ref={projectFormRef}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      onSubmit={addProject}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-10 overflow-hidden"
                    >
                      <h3 className="text-lg font-bold mb-6">{editingProjectId ? 'Editar Projeto' : 'Novo Projeto'}</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {currentView === 'all-projects' && (
                          <div className="space-y-1">
                            <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Cliente</label>
                            <select required name="clientId" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                              <option value="">Selecione um cliente...</option>
                              {clients.map(c => (
                                <option key={c.id} value={c.id}>{c.nome} ({c.empresa})</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome do Projeto</label>
                          <input required name="name" placeholder="Ex: Intro 3D para YouTube" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Status</label>
                          <select name="status" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                            <option value="Ativo">Ativo</option>
                            <option value="Finalizado">Finalizado</option>
                          </select>
                        </div>
                        <div className="space-y-1 md:col-span-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Descrição</label>
                          <textarea name="description" rows={3} placeholder="Detalhes do projeto..." className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Valor (R$)</label>
                          <input required type="number" step="0.01" name="value" placeholder="0,00" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Valor da Diária (R$)</label>
                          <input type="number" step="0.01" name="dailyRate" placeholder="0,00" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-3 mt-8">
                        <button type="button" onClick={() => { setShowProjectForm(false); setEditingProjectId(null); }} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                        <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">
                          {editingProjectId ? 'Salvar Alterações' : 'Criar Projeto'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  <div className="grid grid-cols-1 gap-4">
                    {clientProjects.length === 0 ? (
                      <div className="py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                        <Briefcase className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                        <p className="text-zinc-500">Nenhum projeto registrado para este cliente.</p>
                      </div>
                    ) : (
                      clientProjects.map(project => {
                        const projectWorkDays = workDays.filter(wd => wd.project_id === project.id);
                        const totalDays = projectWorkDays.length;
                        const totalWorkValue = projectWorkDays.reduce((acc, wd) => acc + (Number(wd.daily_rate) || 0), 0);

                        return (
                          <motion.div 
                            layout
                            key={project.id}
                            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-zinc-700 transition-all"
                          >
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-1">
                                <h3 className="text-lg font-bold">{project.nome}</h3>
                                <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full font-bold ${
                                  project.status === 'Ativo' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-zinc-800 text-zinc-500'
                                }`}>
                                  {project.status}
                                </span>
                              </div>
                              <p className="text-zinc-500 text-sm line-clamp-1 mb-4">{project.descricao || 'Sem descrição.'}</p>
                              
                              <div className="flex flex-wrap items-center gap-6">
                                <div className="flex items-center gap-2 text-zinc-400">
                                  <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center">
                                    <Calendar className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase tracking-wider font-bold text-zinc-600">Dias</p>
                                    <p className="text-sm font-mono font-bold">{totalDays}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 text-emerald-500">
                                  <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center">
                                    <TrendingUp className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase tracking-wider font-bold text-emerald-500/50">Total Diárias</p>
                                    <p className="text-sm font-mono font-bold">{formatCurrency(totalWorkValue)}</p>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-8">
                              <div className="text-right">
                                <p className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Valor</p>
                                <p className="text-xl font-mono font-bold text-emerald-400">{formatCurrency(project.valor)}</p>
                              </div>
                              
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => {
                                    setSelectedProjectId(project.id);
                                    setCurrentView('project-details');
                                  }}
                                  className="p-2 text-zinc-600 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-all"
                                  title="Ver Diárias"
                                >
                                  <Calendar className="w-4 h-4" />
                                </button>
                                {project.status === 'Finalizado' ? (
                                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                ) : (
                                  <Clock className="w-5 h-5 text-amber-500" />
                                )}
                                <button 
                                  onClick={() => editProject(project)}
                                  className="p-2 text-zinc-600 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-all"
                                  title="Editar Projeto"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={(e) => deleteProject(project, e)}
                                  className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                  title="Excluir Projeto"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {clientSubView === 'estimates' && (
                <>
                  <div className="flex items-center justify-between mb-8">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <FileText className="w-5 h-5 text-emerald-500" />
                      Orçamentos
                    </h2>
                    <button 
                      onClick={() => setShowEstimateForm(!showEstimateForm)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                      Novo Orçamento
                    </button>
                  </div>

                  {showEstimateForm && (
                    <motion.form 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      onSubmit={addEstimate}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-10 overflow-hidden"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome do Orçamento</label>
                          <input required name="name" placeholder="Ex: Orçamento de Animação v1" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Vincular a Projeto</label>
                          <select required name="projectId" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                            <option value="">Selecione um projeto...</option>
                            {clientProjects.map(p => (
                              <option key={p.id} value={p.id}>{p.nome}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Status Inicial</label>
                          <select name="status" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                            <option value="rascunho">Rascunho</option>
                            <option value="enviado">Enviado</option>
                            <option value="aprovado">Aprovado</option>
                            <option value="recusado">Recusado</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-4 mb-8">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Serviços</h4>
                          <button type="button" onClick={addEstimateService} className="text-xs text-emerald-500 hover:text-emerald-400 font-bold flex items-center gap-1">
                            <Plus className="w-3 h-3" /> Adicionar Serviço
                          </button>
                        </div>
                        
                        {estimateServices.map((service, index) => (
                          <div key={service.id} className="flex gap-4 items-end">
                            <div className="flex-1 space-y-1">
                              <label className="text-[10px] uppercase text-zinc-600 font-bold">Descrição</label>
                              <input 
                                required 
                                value={service.description}
                                onChange={(e) => updateEstimateService(service.id, 'description', e.target.value)}
                                placeholder="Ex: Modelagem 3D" 
                                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                              />
                            </div>
                            <div className="w-32 space-y-1">
                              <label className="text-[10px] uppercase text-zinc-600 font-bold">Valor</label>
                              <input 
                                required 
                                type="number" 
                                value={service.value}
                                onChange={(e) => updateEstimateService(service.id, 'value', Number(e.target.value))}
                                placeholder="0,00" 
                                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                              />
                            </div>
                            <button 
                              type="button" 
                              onClick={() => removeEstimateService(service.id)}
                              className="p-2 text-zinc-600 hover:text-red-400 mb-0.5"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-6 border-t border-zinc-800">
                        <div className="text-xl font-bold">
                          <span className="text-zinc-500 text-sm mr-2">Total:</span>
                          <span className="text-emerald-400 font-mono">{formatCurrency(estimateServices.reduce((acc, s) => acc + s.value, 0))}</span>
                        </div>
                        <div className="flex gap-3">
                          <button type="button" onClick={() => setShowEstimateForm(false)} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">Criar Orçamento</button>
                        </div>
                      </div>
                    </motion.form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {clientEstimates.length === 0 ? (
                      <div className="col-span-full py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                        <FileText className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                        <p className="text-zinc-500">Nenhum orçamento criado ainda.</p>
                      </div>
                    ) : (
                      clientEstimates.map(estimate => (
                        <motion.div 
                          layout
                          key={estimate.id}
                          className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 hover:border-zinc-700 transition-all flex flex-col"
                        >
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <h3 className="text-lg font-bold">{estimate.nome}</h3>
                              <p className="text-xs text-zinc-500 mt-1">
                                Projeto: {projects.find(p => p.id === estimate.project_id)?.nome || 'N/A'}
                              </p>
                            </div>
                            <select 
                              value={estimate.status}
                              onChange={(e) => updateEstimateStatus(estimate.id, e.target.value as Estimate['status'])}
                              className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded-lg font-bold bg-zinc-950 border border-zinc-800 focus:outline-none ${
                                estimate.status === 'aprovado' ? 'text-emerald-500 border-emerald-500/30' : 
                                estimate.status === 'recusado' ? 'text-red-500 border-red-500/30' : 
                                estimate.status === 'enviado' ? 'text-blue-500 border-blue-500/30' : 'text-zinc-500'
                              }`}
                            >
                              <option value="rascunho">Rascunho</option>
                              <option value="enviado">Enviado</option>
                              <option value="aprovado">Aprovado</option>
                              <option value="recusado">Recusado</option>
                            </select>
                          </div>

                          <div className="flex-1 space-y-2 mb-6">
                            {estimate.servicos.map(s => (
                              <div key={s.id} className="flex justify-between text-sm">
                                <span className="text-zinc-400">{s.description}</span>
                                <span className="text-zinc-300 font-mono">{formatCurrency(s.value)}</span>
                              </div>
                            ))}
                          </div>

                          <div className="pt-4 border-t border-zinc-800 flex items-center justify-between">
                            <div className="text-lg font-bold text-emerald-400 font-mono">
                              {formatCurrency(estimate.valor_total)}
                            </div>
                            <div className="flex items-center gap-2">
                              {estimate.status === 'aprovado' && (
                                <button 
                                  onClick={() => setShowInvoiceConversion(estimate.id)}
                                  className="p-2 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-all"
                                  title="Converter em Invoice"
                                >
                                  <Receipt className="w-4 h-4" />
                                </button>
                              )}
                              <button 
                                onClick={() => deleteEstimate(estimate.id)}
                                className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {showInvoiceConversion === estimate.id && (
                            <motion.div 
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              className="mt-4 p-4 bg-zinc-950 border border-emerald-500/30 rounded-xl"
                            >
                              <p className="text-xs font-bold uppercase text-emerald-500 mb-3 flex items-center gap-2">
                                <Calendar className="w-3 h-3" /> Definir Vencimento
                              </p>
                              <input 
                                type="date" 
                                id={`due-date-${estimate.id}`}
                                className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:border-emerald-500"
                                defaultValue={new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                              />
                              <div className="flex gap-2">
                                <button 
                                  onClick={() => setShowInvoiceConversion(null)}
                                  className="flex-1 h-11 text-xs text-zinc-500 hover:text-white transition-colors"
                                >
                                  Cancelar
                                </button>
                                <button 
                                  onClick={() => {
                                    const dateInput = document.getElementById(`due-date-${estimate.id}`) as HTMLInputElement;
                                    convertToInvoice(estimate, dateInput.value);
                                  }}
                                  className="flex-1 h-11 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors"
                                >
                                  Gerar Invoice
                                </button>
                              </div>
                            </motion.div>
                          )}
                        </motion.div>
                      ))
                    )}
                  </div>
                </>
              )}

              {clientSubView === 'invoices' && (
                <>
                  <div className="flex items-center justify-between mb-8">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <Receipt className="w-5 h-5 text-emerald-500" />
                      Invoices
                    </h2>
                    <button 
                      onClick={() => {
                        setFormSelectedClientId(selectedClientId || '');
                        setShowInvoiceForm(!showInvoiceForm);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                      Criar Invoice
                    </button>
                  </div>

                  {showInvoiceForm && (
                    <motion.form 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      onSubmit={addManualInvoice}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-10 overflow-hidden"
                    >
                      <h3 className="text-lg font-bold mb-6">Nova Invoice Manual</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Cliente</label>
                          <select 
                            required 
                            name="clientId" 
                            value={formSelectedClientId}
                            onChange={(e) => setFormSelectedClientId(e.target.value)}
                            className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                          >
                            <option value="">Selecione um cliente...</option>
                            {clients.map(c => (
                              <option key={c.id} value={c.id}>{c.nome} ({c.empresa})</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Projeto</label>
                          <select required name="projectId" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                            <option value="">Selecione um projeto...</option>
                            {projects.filter(p => p.client_id === formSelectedClientId).map(p => (
                              <option key={p.id} value={p.id}>{p.nome}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Número da Invoice</label>
                          <input 
                            required 
                            name="numero" 
                            defaultValue={`#${(invoices.length + 1).toString().padStart(3, '0')}`}
                            className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Data de Emissão</label>
                            <input 
                              required 
                              type="date" 
                              name="dataEmissao" 
                              defaultValue={new Date().toISOString().split('T')[0]}
                              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Vencimento</label>
                            <input 
                              required 
                              type="date" 
                              name="dataVencimento" 
                              defaultValue={new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                            />
                          </div>
                        </div>
                      </div>

                      {/* Items Section */}
                      <div className="mt-8">
                        <div className="flex items-center justify-between mb-4">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Itens da Invoice</label>
                          <button 
                            type="button" 
                            onClick={addInvoiceItem}
                            className="text-xs text-emerald-500 hover:text-emerald-400 font-bold flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" /> Adicionar Item
                          </button>
                        </div>
                        <div className="space-y-3">
                          {invoiceItems.map((item, index) => (
                            <div key={item.id} className="flex gap-3 items-start">
                              <div className="flex-1">
                                <input 
                                  required 
                                  placeholder="Descrição do serviço" 
                                  value={item.description}
                                  onChange={(e) => updateInvoiceItem(item.id, 'description', e.target.value)}
                                  className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 transition-colors" 
                                />
                              </div>
                              <div className="w-32">
                                <input 
                                  required 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="0,00" 
                                  value={item.value || ''}
                                  onChange={(e) => updateInvoiceItem(item.id, 'value', Number(e.target.value))}
                                  className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 transition-colors font-mono" 
                                />
                              </div>
                              {invoiceItems.length > 1 && (
                                <button 
                                  type="button" 
                                  onClick={() => removeInvoiceItem(item.id)}
                                  className="p-3 text-zinc-600 hover:text-red-400 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-8 pt-6 border-t border-zinc-800">
                        <div className="text-right">
                          <p className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Total da Invoice</p>
                          <p className="text-2xl font-mono font-bold text-emerald-400">
                            {formatCurrency(invoiceItems.reduce((acc, s) => acc + s.value, 0))}
                          </p>
                        </div>
                        <div className="flex gap-3">
                          <button type="button" onClick={() => setShowInvoiceForm(false)} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">Criar Invoice</button>
                        </div>
                      </div>
                    </motion.form>
                  )}

                  <div className="grid grid-cols-1 gap-4">
                    {clientInvoices.length === 0 ? (
                      <div className="py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                        <Receipt className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                        <p className="text-zinc-500">Nenhuma invoice gerada ainda.</p>
                      </div>
                    ) : (
                      clientInvoices.map(invoice => (
                        <motion.div 
                          layout
                          key={invoice.id}
                          className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-zinc-700 transition-all"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-1">
                              <span className="text-emerald-500 font-mono font-bold">{invoice.numero}</span>
                              <h3 className="text-lg font-bold">Invoice de Serviços</h3>
                              <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full font-bold ${
                                invoice.status === 'pago' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                              }`}>
                                {invoice.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-zinc-500 mt-1">
                              <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> Emitida: {new Date(invoice.data_emissao).toLocaleDateString()}</span>
                              <span className={`flex items-center gap-1 ${Date.now() > new Date(invoice.data_vencimento).getTime() && invoice.status === 'pendente' ? 'text-red-400 font-bold' : ''}`}>
                                <Clock className="w-3 h-3" /> Vence: {new Date(invoice.data_vencimento).toLocaleDateString()}
                                {Date.now() > new Date(invoice.data_vencimento).getTime() && invoice.status === 'pendente' && <AlertCircle className="w-3 h-3" />}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-8">
                            <div className="text-right">
                              <p className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Total</p>
                              <p className="text-xl font-mono font-bold text-emerald-400">{formatCurrency(invoice.valor_total)}</p>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => generatePDF(invoice)}
                                className="flex items-center gap-2 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 px-3 py-2 rounded-lg text-xs font-bold transition-all"
                                title="Baixar PDF"
                              >
                                <Download className="w-3 h-3" /> PDF
                              </button>
                              {invoice.status === 'pendente' && (
                                <button 
                                  onClick={() => markInvoiceAsPaid(invoice)}
                                  className="flex items-center gap-2 bg-emerald-600/10 text-emerald-500 hover:bg-emerald-600 hover:text-white px-3 py-2 rounded-lg text-xs font-bold transition-all"
                                >
                                  <DollarSign className="w-3 h-3" /> Marcar Pago
                                </button>
                              )}
                              <button 
                                onClick={() => deleteInvoice(invoice)}
                                className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      ))
                    )}
                  </div>
                </>
              )}
            </motion.div>
          )}
            {currentView === 'invoices' && (
              <motion.div
                key="invoices-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
              >
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h1 className="text-3xl font-bold">Invoices</h1>
                    <p className="text-zinc-500 mt-1">Gerencie todas as faturas em um único lugar.</p>
                  </div>
                  <button 
                    onClick={() => {
                      setFormSelectedClientId('');
                      setInvoiceItems([{ id: crypto.randomUUID(), description: '', value: 0 }]);
                      setShowInvoiceForm(true);
                    }}
                    className="bg-zinc-100 text-zinc-950 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 hover:bg-white transition-all active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    Nova Invoice
                  </button>
                </div>

                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-10">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 bg-zinc-800 rounded-xl flex items-center justify-center text-zinc-400">
                        <FileText className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Total</span>
                    </div>
                    <p className="text-2xl font-mono font-bold text-zinc-100">{invoices.length}</p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500">
                        <Clock className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">A Receber</span>
                    </div>
                    <p className="text-2xl font-mono font-bold text-amber-500">
                      {formatCurrency(invoices.filter(i => i.status === 'pendente').reduce((acc, i) => acc + i.valor_total, 0))}
                    </p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Recebido</span>
                    </div>
                    <p className="text-2xl font-mono font-bold text-emerald-500">
                      {formatCurrency(invoices.filter(i => i.status === 'pago').reduce((acc, i) => acc + i.valor_total, 0))}
                    </p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 bg-red-500/10 rounded-xl flex items-center justify-center text-red-500">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Vencidas</span>
                    </div>
                    <p className="text-2xl font-mono font-bold text-red-500">
                      {invoices.filter(i => getInvoiceStatus(i) === 'vencido').length}
                    </p>
                  </div>
                </div>

                {showInvoiceForm && (
                  <motion.form 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    onSubmit={addManualInvoice}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 mb-10 overflow-hidden shadow-2xl"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                      <div className="space-y-1">
                        <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Cliente</label>
                        <select 
                          required 
                          name="clientId" 
                          value={formSelectedClientId}
                          onChange={(e) => setFormSelectedClientId(e.target.value)}
                          className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                        >
                          <option value="">Selecione um cliente...</option>
                          {clients.map(c => (
                            <option key={c.id} value={c.id}>{c.nome} ({c.empresa})</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Projeto</label>
                        <select required name="projectId" className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                          <option value="">Selecione um projeto...</option>
                          {projects.filter(p => p.client_id === formSelectedClientId).map(p => (
                            <option key={p.id} value={p.id}>{p.nome}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Número da Invoice</label>
                        <input 
                          required 
                          name="numero" 
                          defaultValue={`#${(invoices.length + 1).toString().padStart(3, '0')}`}
                          className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Emissão</label>
                          <input 
                            required 
                            type="date" 
                            name="dataEmissao" 
                            defaultValue={new Date().toISOString().split('T')[0]}
                            className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Vencimento</label>
                          <input 
                            required 
                            type="date" 
                            name="dataVencimento" 
                            defaultValue={new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                            className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                      </div>
                    </div>

                    {/* Items Section */}
                    <div className="mt-8">
                      <div className="flex items-center justify-between mb-4">
                        <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Itens da Invoice</label>
                        <button 
                          type="button" 
                          onClick={addInvoiceItem}
                          className="text-xs text-emerald-500 hover:text-emerald-400 font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Adicionar Item
                        </button>
                      </div>
                      <div className="space-y-3">
                        {invoiceItems.map((item, index) => (
                          <div key={item.id} className="flex gap-3 items-start">
                            <div className="flex-1">
                              <input 
                                required 
                                placeholder="Descrição do serviço" 
                                value={item.description}
                                onChange={(e) => updateInvoiceItem(item.id, 'description', e.target.value)}
                                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 transition-colors" 
                              />
                            </div>
                            <div className="w-32">
                              <input 
                                required 
                                type="number" 
                                step="0.01" 
                                placeholder="0,00" 
                                value={item.value || ''}
                                onChange={(e) => updateInvoiceItem(item.id, 'value', Number(e.target.value))}
                                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 transition-colors font-mono" 
                              />
                            </div>
                            {invoiceItems.length > 1 && (
                              <button 
                                type="button" 
                                onClick={() => removeInvoiceItem(item.id)}
                                className="p-3 text-zinc-600 hover:text-red-400 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-between items-center mt-10 pt-6 border-t border-zinc-800">
                      <div>
                        <p className="text-xs text-zinc-500 uppercase font-bold tracking-widest">Total da Invoice</p>
                        <p className="text-3xl font-mono font-bold text-emerald-500">
                          {formatCurrency(invoiceItems.reduce((acc, item) => acc + (item.value || 0), 0))}
                        </p>
                      </div>
                      <div className="flex gap-3">
                        <button type="button" onClick={() => setShowInvoiceForm(false)} className="px-4 py-2 text-zinc-400 hover:text-white transition-colors">Cancelar</button>
                        <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">Criar Invoice</button>
                      </div>
                    </div>
                  </motion.form>
                )}

                {/* Filters */}
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-8 flex flex-wrap gap-4 items-end">
                  <div className="flex-1 min-w-[200px]">
                    <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold mb-2 block">Busca</label>
                    <div className="relative">
                      <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                      <input 
                        type="text" 
                        placeholder="Nº ou Cliente..." 
                        value={invoiceSearch}
                        onChange={(e) => setInvoiceSearch(e.target.value)}
                        className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                      />
                    </div>
                  </div>
                  <div className="w-40">
                    <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold mb-2 block">Status</label>
                    <select 
                      value={invoiceStatusFilter}
                      onChange={(e) => setInvoiceStatusFilter(e.target.value as any)}
                      className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                    >
                      <option value="Todos">Todos</option>
                      <option value="pendente">Pendente</option>
                      <option value="pago">Pago</option>
                      <option value="vencido">Vencido</option>
                    </select>
                  </div>
                  <div className="w-48">
                    <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold mb-2 block">Cliente</label>
                    <select 
                      value={invoiceClientFilter}
                      onChange={(e) => setInvoiceClientFilter(e.target.value)}
                      className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                    >
                      <option value="Todos">Todos Clientes</option>
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div className="w-40">
                    <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold mb-2 block">Mês</label>
                    <select 
                      value={invoiceMonthFilter}
                      onChange={(e) => setInvoiceMonthFilter(e.target.value)}
                      className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                    >
                      <option value="Todos">Todos Meses</option>
                      {Array.from(new Set(invoices.map(i => i.data_emissao.substring(0, 7)))).sort().reverse().map(month => (
                        <option key={month} value={month}>{month}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Invoices Table */}
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[1000px]">
                    <thead>
                      <tr className="bg-zinc-950/50 border-b border-zinc-800">
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Nº</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Cliente</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Projeto</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Emissão</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Vencimento</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold text-right">Valor</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold">Status</th>
                        <th className="px-6 py-4 text-xs uppercase tracking-wider text-zinc-500 font-bold"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {invoices
                        .filter(i => {
                          const status = getInvoiceStatus(i);
                          const client = clients.find(c => c.id === i.client_id);
                          const matchesSearch = i.numero.toLowerCase().includes(invoiceSearch.toLowerCase()) || 
                                              (client?.nome || '').toLowerCase().includes(invoiceSearch.toLowerCase());
                          const matchesStatus = invoiceStatusFilter === 'Todos' || status === invoiceStatusFilter;
                          const matchesClient = invoiceClientFilter === 'Todos' || i.client_id === invoiceClientFilter;
                          const matchesMonth = invoiceMonthFilter === 'Todos' || i.data_emissao.startsWith(invoiceMonthFilter);
                          return matchesSearch && matchesStatus && matchesClient && matchesMonth;
                        })
                        .map(invoice => {
                          const client = clients.find(c => c.id === invoice.client_id);
                          const project = projects.find(p => p.id === invoice.project_id);
                          const status = getInvoiceStatus(invoice);
                          
                          return (
                            <tr key={invoice.id} className="hover:bg-zinc-800/30 transition-colors">
                              <td className="px-6 py-4 font-mono font-bold text-emerald-500">{invoice.numero}</td>
                              <td className="px-6 py-4">
                                <div className="font-bold">{client?.nome}</div>
                                <div className="text-[10px] text-zinc-500 uppercase tracking-tighter">{client?.empresa}</div>
                              </td>
                              <td className="px-6 py-4 text-sm text-zinc-400">{project?.nome || '-'}</td>
                              <td className="px-6 py-4 text-sm text-zinc-500">{new Date(invoice.data_emissao).toLocaleDateString()}</td>
                              <td className="px-6 py-4 text-sm text-zinc-500">
                                <span className={status === 'vencido' ? 'text-red-400 font-bold' : ''}>
                                  {new Date(invoice.data_vencimento).toLocaleDateString()}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right font-mono font-bold text-emerald-400">{formatCurrency(invoice.valor_total)}</td>
                              <td className="px-6 py-4">
                                <span className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded-full font-bold ${
                                  status === 'pago' ? 'bg-emerald-500/10 text-emerald-500' : 
                                  status === 'vencido' ? 'bg-red-500/10 text-red-500' : 
                                  'bg-amber-500/10 text-amber-500'
                                }`}>
                                  {status}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button 
                                    onClick={() => generatePDF(invoice)}
                                    className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all"
                                    title="Gerar PDF"
                                  >
                                    <Download className="w-4 h-4" />
                                  </button>
                                  {status !== 'pago' && (
                                    <button 
                                      onClick={() => markInvoiceAsPaid(invoice)}
                                      className="p-2 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-all"
                                      title="Marcar como Pago"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => {
                                      setSelectedClientId(invoice.client_id);
                                      setClientSubView('invoices');
                                      setCurrentView('projects');
                                    }}
                                    className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all"
                                    title="Ver Detalhes"
                                  >
                                    <ChevronRight className="w-4 h-4" />
                                  </button>
                                  <button 
                                    onClick={() => deleteInvoice(invoice)}
                                    className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                    title="Deletar"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      {invoices.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-6 py-20 text-center text-zinc-500">Nenhuma invoice encontrada.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {currentView === 'project-details' && (
              <motion.div
                key="project-details-view"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                {(() => {
                  const project = projects.find(p => p.id === selectedProjectId);
                  const client = clients.find(c => c.id === project?.client_id);
                  const projectWorkDays = workDays.filter(wd => wd.project_id === selectedProjectId);
                  const totalDays = projectWorkDays.length;
                  const totalValue = projectWorkDays.reduce((acc, wd) => acc + (Number(wd.daily_rate) || 0), 0);

                  if (!project) return <div>Projeto não encontrado.</div>;

                  return (
                    <>
                      <div className="flex items-center gap-4 mb-8">
                        <button 
                          onClick={() => setCurrentView('all-projects')}
                          className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div>
                          <h1 className="text-3xl font-bold">{project.nome}</h1>
                          <p className="text-zinc-500 flex items-center gap-2">
                            <Briefcase className="w-3 h-3" /> {client?.nome} ({client?.empresa})
                          </p>
                        </div>
                      </div>

                      {/* Summary Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                          <div className="flex items-center justify-between mb-4">
                            <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500">
                              <Calendar className="w-5 h-5" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Dias Trabalhados</span>
                          </div>
                          <p className="text-2xl font-mono font-bold text-white">{totalDays}</p>
                        </div>
                        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                          <div className="flex items-center justify-between mb-4">
                            <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500">
                              <DollarSign className="w-5 h-5" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Valor da Diária</span>
                          </div>
                          <p className="text-2xl font-mono font-bold text-white">{formatCurrency(project?.valor_diaria || 0)}</p>
                        </div>
                        <div className="bg-zinc-900 border border-emerald-500/30 rounded-2xl p-6 bg-emerald-500/5">
                          <div className="flex items-center justify-between mb-4">
                            <div className="w-10 h-10 bg-emerald-500/20 rounded-xl flex items-center justify-center text-emerald-500">
                              <TrendingUp className="w-5 h-5" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500">Total do Trabalho</span>
                          </div>
                          <p className="text-2xl font-mono font-bold text-emerald-400">{formatCurrency(totalValue)}</p>
                        </div>
                      </div>

                      {/* Diárias Section */}
                      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 mb-10">
                        <div className="flex items-center justify-between mb-8">
                          <h2 className="text-xl font-bold flex items-center gap-2">
                            <Clock className="w-5 h-5 text-emerald-500" />
                            Registro de Diárias
                          </h2>
                          {totalDays > 0 && (
                            <button 
                              onClick={() => generateInvoiceFromWorkDays(project, projectWorkDays)}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all active:scale-95"
                            >
                              <FileText className="w-4 h-4" />
                              Gerar Invoice das Diárias
                            </button>
                          )}
                        </div>

                        <form onSubmit={addWorkDay} className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10 p-6 bg-zinc-950 border border-zinc-800 rounded-xl">
                          <div className="space-y-1">
                            <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Data</label>
                            <input required type="date" name="date" defaultValue={new Date().toISOString().split('T')[0]} className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                          </div>
                          <div className="space-y-1 md:col-span-1">
                            <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">O que foi feito?</label>
                            <input required name="description" placeholder="Ex: Edição de vídeo, Reunião..." className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                          </div>
                          <div className="flex items-end">
                            <button type="submit" className="w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition-colors flex items-center justify-center gap-2">
                              <Plus className="w-4 h-4" /> Registrar Diária
                            </button>
                          </div>
                        </form>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-zinc-800">
                                <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-zinc-500">Data</th>
                                <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-zinc-500">Descrição</th>
                                <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-zinc-500 text-right">Valor da Diária</th>
                                <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-zinc-500 text-right">Ações</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800">
                              {projectWorkDays.map(wd => (
                                <tr key={wd.id} className="hover:bg-zinc-800/30 transition-colors">
                                  <td className="px-4 py-4 text-sm text-zinc-400">{new Date(wd.date).toLocaleDateString()}</td>
                                  <td className="px-4 py-4 text-sm text-white">{wd.description}</td>
                                  <td className="px-4 py-4 text-sm text-right font-mono text-emerald-400">{formatCurrency(wd.daily_rate)}</td>
                                  <td className="px-4 py-4 text-right">
                                    <button 
                                      onClick={() => deleteWorkDay(wd.id)}
                                      className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                              {projectWorkDays.length === 0 && (
                                <tr>
                                  <td colSpan={4} className="px-4 py-10 text-center text-zinc-600 italic">Nenhuma diária registrada para este projeto.</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Tasks Section */}
                      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 mb-10">
                        <div className="flex items-center justify-between mb-8">
                          <h2 className="text-xl font-bold flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                            Tarefas do Projeto
                          </h2>
                        </div>

                        {(() => {
                          const projectTasks = tasks.filter(t => t.project_id === selectedProjectId);
                          const completedTasks = projectTasks.filter(t => t.completed).length;
                          const totalTasksCount = projectTasks.length;
                          const progress = totalTasksCount > 0 ? Math.round((completedTasks / totalTasksCount) * 100) : 0;
                          
                          const sortedTasks = [...projectTasks].sort((a, b) => {
                            if (a.completed !== b.completed) {
                              return a.completed ? 1 : -1;
                            }
                            const priorityOrder = { high: 0, medium: 1, low: 2 };
                            return priorityOrder[a.priority] - priorityOrder[b.priority];
                          });

                          return (
                            <>
                              {/* Task Summary */}
                              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
                                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">Total</p>
                                  <p className="text-xl font-bold text-white">{totalTasksCount}</p>
                                </div>
                                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                                  <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-500 mb-1">Concluídas</p>
                                  <p className="text-xl font-bold text-emerald-400">{completedTasks}</p>
                                </div>
                                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-500 mb-1">Pendentes</p>
                                  <p className="text-xl font-bold text-amber-400">{totalTasksCount - completedTasks}</p>
                                </div>
                                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-2">Progresso: {progress}%</p>
                                  <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                                    <div 
                                      className="h-full bg-emerald-500 transition-all duration-500" 
                                      style={{ width: `${progress}%` }}
                                    />
                                  </div>
                                </div>
                              </div>

                              {/* Add Task Form */}
                              <form onSubmit={addTask} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10 p-6 bg-zinc-950 border border-zinc-800 rounded-xl">
                                <div className="space-y-1 md:col-span-2">
                                  <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome da Tarefa</label>
                                  <input required name="name" placeholder="O que precisa ser feito?" className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Prazo</label>
                                  <input type="date" name="due_date" className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Prioridade</label>
                                  <select name="priority" className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors">
                                    <option value="low">Baixa</option>
                                    <option value="medium" selected>Média</option>
                                    <option value="high">Alta</option>
                                  </select>
                                </div>
                                <div className="md:col-span-3 space-y-1">
                                  <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Descrição (Opcional)</label>
                                  <input name="description" placeholder="Mais detalhes sobre a tarefa..." className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-500 transition-colors" />
                                </div>
                                <div className="flex items-end">
                                  <button type="submit" className="w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition-colors flex items-center justify-center gap-2">
                                    <Plus className="w-4 h-4" /> Adicionar Tarefa
                                  </button>
                                </div>
                              </form>

                              {/* Task List */}
                              <div className="space-y-3">
                                {sortedTasks.map(task => {
                                  const isOverdue = task.due_date && !task.completed && new Date(task.due_date) < new Date(new Date().setHours(0,0,0,0));
                                  const priorityColors = {
                                    low: 'bg-zinc-800 text-zinc-400',
                                    medium: 'bg-amber-500/10 text-amber-500',
                                    high: 'bg-red-500/10 text-red-500'
                                  };
                                  const priorityLabels = {
                                    low: 'Baixa',
                                    medium: 'Média',
                                    high: 'Alta'
                                  };

                                  return (
                                    <div 
                                      key={task.id} 
                                      className={`flex items-center gap-4 p-4 bg-zinc-950 border border-zinc-800 rounded-xl transition-all ${task.completed ? 'opacity-50' : ''}`}
                                    >
                                      <button 
                                        onClick={() => toggleTaskCompletion(task)}
                                        className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                                          task.completed 
                                            ? 'bg-emerald-500 border-emerald-500 text-white' 
                                            : 'border-zinc-700 hover:border-emerald-500'
                                        }`}
                                      >
                                        {task.completed && <CheckCircle2 className="w-4 h-4" />}
                                      </button>
                                      
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-3 mb-1">
                                          <h3 className={`font-bold truncate ${task.completed ? 'line-through text-zinc-500' : 'text-white'}`}>
                                            {task.name}
                                          </h3>
                                          <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${priorityColors[task.priority]}`}>
                                            {priorityLabels[task.priority]}
                                          </span>
                                        </div>
                                        {task.description && (
                                          <p className="text-xs text-zinc-500 truncate mb-1">{task.description}</p>
                                        )}
                                        {task.due_date && (
                                          <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest ${isOverdue ? 'text-red-500' : 'text-zinc-500'}`}>
                                            <Calendar className="w-3 h-3" />
                                            {new Date(task.due_date).toLocaleDateString()}
                                          </div>
                                        )}
                                      </div>

                                      <button 
                                        onClick={() => deleteTask(task)}
                                        className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  );
                                })}
                                {projectTasks.length === 0 && (
                                  <div className="py-10 text-center text-zinc-600 italic">Nenhuma tarefa registrada para este projeto.</div>
                                )}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </>
                  );
                })()}
              </motion.div>
            )}

            {currentView === 'profile' && (
              <motion.div
                key="profile-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-4xl mx-auto"
              >
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h1 className="text-3xl font-bold">Meu Perfil</h1>
                    <p className="text-zinc-500 mt-1">Configure seus dados para as invoices profissionais.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {/* Logo Upload Section */}
                  <div className="md:col-span-1">
                    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-center">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-6">Sua Logo</h3>
                      <div className="relative group mx-auto w-[120px] h-[120px] mb-6">
                        <div className="w-full h-full rounded-2xl bg-zinc-950 border-2 border-dashed border-zinc-800 flex items-center justify-center overflow-hidden">
                          {logoPreview || profile?.logo_url ? (
                            <img src={logoPreview || profile?.logo_url} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-emerald-500/10 text-emerald-500 font-bold text-3xl">
                              {getInitials(profile?.full_name || session.user.user_metadata?.full_name || '')}
                            </div>
                          )}
                        </div>
                        <label className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer rounded-2xl">
                          <input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} />
                          <span className="text-xs font-bold text-white flex items-center gap-2">
                            <Upload className="w-4 h-4" /> Alterar
                          </span>
                        </label>
                      </div>
                      <p className="text-[10px] text-zinc-500 leading-relaxed">
                        Recomendado: PNG ou SVG com fundo transparente.
                      </p>
                    </div>
                  </div>

                  {/* Profile Form Section */}
                  <div className="md:col-span-2">
                    <form onSubmit={updateProfile} className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Nome Completo / Razão Social</label>
                          <input 
                            required 
                            name="full_name" 
                            defaultValue={profile?.full_name || ''}
                            placeholder="Seu Nome ou Empresa" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Email de Contato</label>
                          <input 
                            required 
                            type="email"
                            name="email" 
                            defaultValue={profile?.email || ''}
                            placeholder="contato@exemplo.com" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Telefone</label>
                          <input 
                            name="phone" 
                            defaultValue={profile?.phone || ''}
                            placeholder="(00) 00000-0000" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">CEP</label>
                          <input 
                            name="zip_code" 
                            defaultValue={profile?.zip_code || ''}
                            placeholder="00000-000" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Endereço Completo</label>
                        <input 
                          name="address" 
                          defaultValue={profile?.address || ''}
                          placeholder="Rua, Número, Bairro" 
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Cidade</label>
                          <input 
                            name="city" 
                            defaultValue={profile?.city || ''}
                            placeholder="Sua Cidade" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Estado</label>
                          <input 
                            name="state" 
                            defaultValue={profile?.state || ''}
                            placeholder="UF" 
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors" 
                          />
                        </div>
                      </div>

                      <div className="pt-4">
                        <button 
                          type="submit" 
                          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-emerald-600/20"
                        >
                          Salvar Alterações
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* PDF Config Modal */}
      <AnimatePresence>
        {isConfigModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsConfigModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold flex items-center gap-3">
                  <Settings className="w-6 h-6 text-emerald-500" />
                  Configurar PDF
                </h2>
                <button onClick={() => setIsConfigModalOpen(false)} className="text-zinc-500 hover:text-white transition-colors">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-8">
                {/* Language Selector */}
                <div className="space-y-4">
                  <label className="text-xs uppercase tracking-widest text-zinc-500 font-bold flex items-center gap-2">
                    <Globe className="w-4 h-4" /> Idioma
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      { id: 'pt', label: '🇧🇷 Português' },
                      { id: 'en', label: '🇺🇸 Inglês' },
                      { id: 'es', label: '🇪🇸 Espanhol' }
                    ].map(lang => (
                      <button
                        key={lang.id}
                        onClick={() => setPdfConfig(prev => ({ ...prev, language: lang.id as any }))}
                        className={`flex items-center justify-between px-6 py-4 rounded-2xl border transition-all ${
                          pdfConfig.language === lang.id 
                            ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400' 
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        <span className="font-bold">{lang.label}</span>
                        {pdfConfig.language === lang.id && <CheckCircle2 className="w-5 h-5" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Currency Selector */}
                <div className="space-y-4">
                  <label className="text-xs uppercase tracking-widest text-zinc-500 font-bold flex items-center gap-2">
                    <Coins className="w-4 h-4" /> Moeda
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      { id: 'BRL', label: 'R$ — Real Brasileiro' },
                      { id: 'USD', label: 'US$ — Dólar Americano' },
                      { id: 'EUR', label: '€ — Euro' }
                    ].map(curr => (
                      <button
                        key={curr.id}
                        onClick={() => setPdfConfig(prev => ({ ...prev, currency: curr.id as any }))}
                        className={`flex items-center justify-between px-6 py-4 rounded-2xl border transition-all ${
                          pdfConfig.currency === curr.id 
                            ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400' 
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        <span className="font-bold">{curr.label}</span>
                        {pdfConfig.currency === curr.id && <CheckCircle2 className="w-5 h-5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    onClick={() => setIsConfigModalOpen(false)}
                    className="flex-1 px-6 py-4 rounded-2xl border border-zinc-800 text-zinc-400 font-bold hover:bg-zinc-800 transition-all"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={executePDFGeneration}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-2xl transition-all shadow-lg shadow-emerald-600/20"
                  >
                    Gerar PDF
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, x: 20, y: 0 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className={`fixed top-6 right-6 z-[100] px-6 py-3 rounded-xl shadow-2xl flex items-center gap-3 border ${
              notification.type === 'success' 
                ? 'bg-emerald-600 border-emerald-500 text-white' 
                : 'bg-red-600 border-red-500 text-white'
            }`}
          >
            {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="font-bold text-sm">{notification.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden PDF Templates */}
      <div className="fixed top-[-9999px] left-[-9999px]">
        {invoices.map(invoice => {
          const client = clients.find(c => c.id === invoice.client_id);
          return (
            <div 
              key={`pdf-${invoice.id}`} 
              id={`invoice-pdf-${invoice.id}`}
              className="w-[210mm] min-h-[297mm] p-[20mm] font-sans"
              style={{ backgroundColor: '#09090b', color: '#f4f4f5' }}
            >
              {/* Header */}
              <div className="flex justify-between items-start mb-16">
                <div>
                  {pdfLogoBase64 ? (
                    <div className="w-32 h-32">
                      <img src={pdfLogoBase64} alt="Logo" className="w-full h-full object-contain" />
                    </div>
                  ) : (
                    <p className="text-2xl font-bold mt-4" style={{ color: '#f4f4f5' }}>{profile?.full_name}</p>
                  )}
                </div>
                <div className="text-right">
                  <h1 className="text-4xl font-bold mb-4 tracking-tighter" style={{ color: '#10b981' }}>{translations[pdfConfig.language].invoice}</h1>
                  <p className="text-xl font-mono font-bold" style={{ color: '#a1a1aa' }}>{invoice.numero}</p>
                </div>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-12 mb-16">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest mb-4 border-b pb-2" style={{ color: '#71717a', borderColor: '#27272a' }}>{translations[pdfConfig.language].from}</h3>
                  <p className="text-lg font-bold" style={{ color: '#f4f4f5' }}>{profile?.full_name || 'Seu Nome'}</p>
                  <p className="text-sm" style={{ color: '#a1a1aa' }}>{profile?.email}</p>
                  <p className="text-sm" style={{ color: '#a1a1aa' }}>{profile?.phone}</p>
                  <p className="text-sm mt-2" style={{ color: '#a1a1aa' }}>{profile?.address}</p>
                  <p className="text-sm" style={{ color: '#a1a1aa' }}>{profile?.city}, {profile?.state} - {profile?.zip_code}</p>
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest mb-4 border-b pb-2" style={{ color: '#71717a', borderColor: '#27272a' }}>{translations[pdfConfig.language].to}</h3>
                  <p className="text-lg font-bold" style={{ color: '#f4f4f5' }}>{client?.nome}</p>
                  <p className="text-sm" style={{ color: '#a1a1aa' }}>{client?.empresa}</p>
                  <p className="text-sm" style={{ color: '#a1a1aa' }}>{client?.email}</p>
                </div>
              </div>

              {/* Dates */}
              <div className="flex gap-12 mb-16 p-6 rounded-2xl border" style={{ backgroundColor: 'rgba(24, 24, 27, 0.5)', borderColor: '#27272a' }}>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: '#71717a' }}>{translations[pdfConfig.language].issueDate}</p>
                  <p className="text-sm font-medium">{new Date(invoice.data_emissao).toLocaleDateString(pdfConfig.language === 'pt' ? 'pt-BR' : pdfConfig.language === 'en' ? 'en-US' : 'es-ES')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: '#71717a' }}>{translations[pdfConfig.language].dueDate}</p>
                  <p className="text-sm font-medium">{new Date(invoice.data_vencimento).toLocaleDateString(pdfConfig.language === 'pt' ? 'pt-BR' : pdfConfig.language === 'en' ? 'en-US' : 'es-ES')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: '#71717a' }}>{translations[pdfConfig.language].status}</p>
                  <p className="text-sm font-bold uppercase" style={{ 
                    color: getInvoiceStatus(invoice) === 'pago' ? '#10b981' : 
                           getInvoiceStatus(invoice) === 'vencido' ? '#ef4444' : '#f59e0b' 
                  }}>
                    {translations[pdfConfig.language][`status_${getInvoiceStatus(invoice)}` as keyof typeof translations['pt']]}
                  </p>
                </div>
              </div>

              {/* Services Table */}
              <div className="mb-16">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2" style={{ borderColor: '#27272a' }}>
                      <th className="py-4 text-xs font-bold uppercase tracking-widest" style={{ color: '#71717a' }}>{translations[pdfConfig.language].description}</th>
                      <th className="py-4 text-right text-xs font-bold uppercase tracking-widest" style={{ color: '#71717a' }}>{translations[pdfConfig.language].amount}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: '#18181b' }}>
                    {invoice.servicos.map((s, idx) => (
                      <tr key={idx}>
                        <td className="py-6 font-medium" style={{ color: '#f4f4f5' }}>{s.description}</td>
                        <td className="py-6 text-right font-mono" style={{ color: '#f4f4f5' }}>{formatCurrencyPDF(s.value, pdfConfig.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-64 space-y-4">
                  <div className="flex justify-between items-center" style={{ color: '#71717a' }}>
                    <span className="text-xs font-bold uppercase tracking-widest">{translations[pdfConfig.language].subtotal}</span>
                    <span className="font-mono">{formatCurrencyPDF(invoice.valor_total, pdfConfig.currency)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-4 border-t" style={{ borderColor: '#27272a' }}>
                    <span className="text-sm font-bold uppercase tracking-widest" style={{ color: '#f4f4f5' }}>{translations[pdfConfig.language].total}</span>
                    <span className="text-2xl font-mono font-bold" style={{ color: '#34d399' }}>{formatCurrencyPDF(invoice.valor_total, pdfConfig.currency)}</span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-auto pt-20 text-center">
                <p className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: '#52525b' }}>
                  {translations[pdfConfig.language].generatedBy}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {isDeleteModalOpen && projectToDelete && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDeleteModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center text-red-500">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Excluir projeto</h2>
                  <p className="text-zinc-500 text-sm">Esta ação não pode ser desfeita.</p>
                </div>
              </div>

              <p className="text-zinc-300 mb-8 leading-relaxed">
                Tem certeza que deseja excluir o projeto <span className="text-white font-bold">"{projectToDelete.nome}"</span>?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="flex-1 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDeleteProject}
                  disabled={loading}
                  className="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Excluir
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Invoice Delete Confirmation Modal */}
      <AnimatePresence>
        {isInvoiceDeleteModalOpen && invoiceToDelete && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsInvoiceDeleteModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center text-red-500">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Excluir invoice</h2>
                  <p className="text-zinc-500 text-sm">Esta ação não pode ser desfeita.</p>
                </div>
              </div>

              <p className="text-zinc-300 mb-8 leading-relaxed">
                Tem certeza que deseja excluir a invoice <span className="text-white font-bold">"{invoiceToDelete.numero}"</span>?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsInvoiceDeleteModalOpen(false)}
                  className="flex-1 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDeleteInvoice}
                  disabled={loading}
                  className="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Excluir
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Task Delete Confirmation Modal */}
      <AnimatePresence>
        {isTaskDeleteModalOpen && taskToDelete && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTaskDeleteModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center text-red-500">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Excluir tarefa</h2>
                  <p className="text-zinc-500 text-sm">Esta ação não pode ser desfeita.</p>
                </div>
              </div>

              <p className="text-zinc-300 mb-8 leading-relaxed">
                Tem certeza que deseja excluir a tarefa <span className="text-white font-bold">"{taskToDelete.name}"</span>?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsTaskDeleteModalOpen(false)}
                  className="flex-1 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDeleteTask}
                  className="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer Info */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-zinc-900 mt-20 flex flex-col md:flex-row justify-between items-center gap-6 text-zinc-600 text-xs text-center md:text-left">
        <p>© 2024 MotionFlow Manager — Vercel Ready (Supabase Client)</p>
        <div className="flex flex-wrap justify-center gap-4 md:gap-6">
          <span>{clients.length} Clientes</span>
          <span>{projects.length} Projetos</span>
          <span>{formatCurrency(projects.reduce((acc, p) => acc + p.valor, 0))} em carteira</span>
        </div>
      </footer>
    </div>
  );
}
