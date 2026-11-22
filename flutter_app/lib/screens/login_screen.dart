import 'package:flutter/material.dart';
import '../config.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/theme.dart';
import 'main_navigation.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _isLogin = true;
  bool _loading = false;
  bool _acceptedTerms = false;
  bool _showPassword = false;
  bool _showConfirmPassword = false;
  final _formKey = GlobalKey<FormState>();

  // Controllers
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _confirmPasswordCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _studentIdCtrl = TextEditingController();
  final _programCtrl = TextEditingController(text: 'BSCS');
  final _yearCtrl = TextEditingController(text: '1st Year');
  final _departmentCtrl = TextEditingController(text: 'College of Information Technology Education');

  // Example choices; replace with your campus's official program/college list.
  static const Map<String, List<String>> _collegePrograms = {
    'College of Information Technology Education': ['BSCS'],
    'College of Engineering Technology': ['BSCE'],
    'College of Teacher Education': ['BSEd', 'BEEd'],
    'College of Business and Management': ['BSBA', 'BSA'],
    'College of Arts and Sciences': ['BS Biology', 'BS Mathematics'],
  };


  final _yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _confirmPasswordCtrl.dispose();
    _nameCtrl.dispose();
    _studentIdCtrl.dispose();
    _programCtrl.dispose();
    _yearCtrl.dispose();
    _departmentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (!_isLogin && !_acceptedTerms) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please agree to the Privacy Policy and Terms and Conditions.')),
      );
      return;
    }
    setState(() => _loading = true);
    try {
      Map<String, dynamic> result;
      if (_isLogin) {
        result = await ApiService.login(_emailCtrl.text.trim(), _passwordCtrl.text);
      } else {
        result = await ApiService.register({
          'email': _emailCtrl.text.trim(),
          'password': _passwordCtrl.text,
          'name': _nameCtrl.text.trim(),
          'role': 'STUDENT',
          'studentId': _studentIdCtrl.text.trim(),
          'program': _programCtrl.text.trim(),
          'yearLevel': _yearCtrl.text.trim(),
          'department': _departmentCtrl.text.trim(),
          'acceptedTerms': _acceptedTerms,
        });
      }
      final user = User.fromJson(result['user']);
      if (!mounted) return;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => MainNavigation(user: user)),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.background,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(colors: [AppTheme.primary, AppTheme.primaryDark], begin: Alignment.topLeft, end: Alignment.bottomRight),
                        borderRadius: BorderRadius.circular(24),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 52, height: 52,
                            decoration: BoxDecoration(color: AppTheme.accent, borderRadius: BorderRadius.circular(16)),
                            child: const Icon(Icons.campaign_rounded, color: AppTheme.primary, size: 28),
                          ),
                          const SizedBox(height: 20),
                          const Text('YOUR CAMPUS, CONNECTED', style: TextStyle(color: AppTheme.accent, fontSize: 10, letterSpacing: 1.3, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 8),
                          Text(AppConfig.appName, style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 6),
                          const Text('Your university updates, all in one place.', style: TextStyle(color: Colors.white, height: 1.5)),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                    Container(
                      padding: const EdgeInsets.all(22),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: AppTheme.border),
                        boxShadow: [BoxShadow(color: AppTheme.primaryDark.withAlpha(8), blurRadius: 24, offset: const Offset(0, 8))],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                    Text(_isLogin ? 'Welcome back' : 'Join UniConnect', style: Theme.of(context).textTheme.headlineMedium),
                    const SizedBox(height: 6),
                    Text(_isLogin ? 'Sign in to catch up on campus.' : 'Create your student account to get started.', style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: AppTheme.textSecondary)),
                    const SizedBox(height: 22),

                    // Toggle
                    Container(
                      decoration: BoxDecoration(
                        color: AppTheme.background,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppTheme.border),
                      ),
                      padding: const EdgeInsets.all(4),
                      child: Row(
                        children: [
                          Expanded(
                            child: GestureDetector(
                              onTap: () => setState(() => _isLogin = true),
                              child: Container(
                                padding: const EdgeInsets.symmetric(vertical: 10),
                                decoration: BoxDecoration(
                                  color: _isLogin ? AppTheme.primary : Colors.transparent,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  'Sign In',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: _isLogin ? Colors.white : AppTheme.textSecondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          Expanded(
                            child: GestureDetector(
                              onTap: () => setState(() => _isLogin = false),
                              child: Container(
                                padding: const EdgeInsets.symmetric(vertical: 10),
                                decoration: BoxDecoration(
                                  color: !_isLogin ? AppTheme.primary : Colors.transparent,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  'Register',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: !_isLogin ? Colors.white : AppTheme.textSecondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 24),

                    if (!_isLogin) ...[
                      _label('Full Name'),
                      _textField(_nameCtrl, 'Juan Dela Cruz',
                          validator: (v) => v!.isEmpty ? 'Required' : null),
                      const SizedBox(height: 14),
                      _label('Student ID'),
                      _textField(_studentIdCtrl, '2021-00123'),
                      const SizedBox(height: 14),
                      _label('Department / College'),
                      DropdownButtonFormField<String>(
                        value: _departmentCtrl.text,
                        isExpanded: true,
                        decoration: const InputDecoration(border: OutlineInputBorder()),
                        items: _collegePrograms.keys
                            .map((college) => DropdownMenuItem(
                                  value: college,
                                  child: Text(college, overflow: TextOverflow.ellipsis),
                                ))
                            .toList(),
                        onChanged: (college) {
                          if (college == null) return;
                          setState(() {
                            _departmentCtrl.text = college;
                            _programCtrl.text = _collegePrograms[college]!.first;
                          });
                        },
                        validator: (value) => value == null ? 'Select a college' : null,
                      ),
                      const SizedBox(height: 14),
                      _label('Program'),
                      DropdownButtonFormField<String>(
                        key: ValueKey(_departmentCtrl.text),
                        value: _programCtrl.text,
                        isExpanded: true,
                        decoration: const InputDecoration(border: OutlineInputBorder()),
                        items: _collegePrograms[_departmentCtrl.text]!
                            .map((program) => DropdownMenuItem(
                                  value: program,
                                  child: Text(program),
                                ))
                            .toList(),
                        onChanged: (program) {
                          if (program != null) setState(() => _programCtrl.text = program);
                        },
                        validator: (value) => value == null ? 'Select a program' : null,
                      ),
                      const SizedBox(height: 14),
                      _label('Year Level'),
                      DropdownButtonFormField<String>(
                        value: _yearCtrl.text,
                        decoration: const InputDecoration(border: OutlineInputBorder()),
                        items: _yearLevels
                            .map((year) => DropdownMenuItem(value: year, child: Text(year)))
                            .toList(),
                        onChanged: (year) {
                          if (year != null) setState(() => _yearCtrl.text = year);
                        },
                      ),
                      const SizedBox(height: 14),
                    ],

                    _label('Email'),
                    _textField(_emailCtrl, 'Enter your email address',
                        icon: Icons.mail_outline_rounded,
                        keyboardType: TextInputType.emailAddress,
                        validator: (v) => v!.isEmpty || !v.contains('@') ? 'Valid email required' : null),
                    const SizedBox(height: 14),

                    _label('Password'),
                    _textField(_passwordCtrl, 'Enter your password',
                        icon: Icons.lock_outline_rounded,
                        obscure: !_showPassword,
                        suffix: IconButton(
                          tooltip: _showPassword ? 'Hide password' : 'Show password',
                          onPressed: () => setState(() => _showPassword = !_showPassword),
                          icon: Icon(_showPassword ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                        ),
                        validator: (v) => v!.length < 6 ? 'At least 6 characters' : null),
                    if (!_isLogin) ...[
                      const SizedBox(height: 14),
                      _label('Confirm Password'),
                      _textField(
                        _confirmPasswordCtrl,
                        'Confirm your password',
                        icon: Icons.lock_outline_rounded,
                        obscure: !_showConfirmPassword,
                        suffix: IconButton(
                          tooltip: _showConfirmPassword ? 'Hide password' : 'Show password',
                          onPressed: () => setState(() => _showConfirmPassword = !_showConfirmPassword),
                          icon: Icon(_showConfirmPassword ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                        ),
                        validator: (value) {
                          if (value == null || value.isEmpty) return 'Confirm your password';
                          if (value != _passwordCtrl.text) return 'Passwords do not match';
                          return null;
                        },
                      ),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Checkbox(
                            value: _acceptedTerms,
                            onChanged: (value) => setState(() => _acceptedTerms = value ?? false),
                          ),
                          Expanded(
                            child: Wrap(
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                const Text('I agree to the '),
                                TextButton(onPressed: () => _showPolicy('Privacy Policy'), child: const Text('Privacy Policy')),
                                const Text(' and '),
                                TextButton(onPressed: () => _showPolicy('Terms and Conditions'), child: const Text('Terms and Conditions')),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                    ] else
                      const SizedBox(height: 24),

                    SizedBox(
                      height: 52,
                      child: ElevatedButton(
                      onPressed: _loading ? null : _submit,
                      child: _loading
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(_isLogin ? 'Sign In' : 'Create Account'),
                      ),
                    ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 22),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.school_outlined, size: 16, color: AppTheme.primary),
                        const SizedBox(width: 8),
                        Flexible(child: Text('Stay informed. Stay connected.', textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600))),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  void _showPolicy(String title) {
    final isPrivacy = title == 'Privacy Policy';
    final sections = isPrivacy
        ? <(String, String)>[
            ('Information you provide',
                'When you register, UniConnect collects your name, email address, password, student ID, college, program, and year level. It also stores the Certificate of Registration photo you submit for account verification, feedback, and questions you submit to UniBot.'),
            ('How information is used',
                'Your account information is used to sign you in and show announcements relevant to your profile. Announcement views and feedback support engagement analytics. UniBot questions and conversation history are used to answer your questions.'),
            ('AI-assisted features',
                'UniConnect uses external AI services to help process announcements, feedback, and UniBot questions. Please avoid including sensitive personal information in your questions or feedback.'),
            ('Questions about your data',
                'Contact your university administrator if you have questions about your account, access to your information, or a request to correct or remove it.'),
          ]
        : <(String, String)>[
            ('Using UniConnect',
                'UniConnect provides university announcements and related tools for students. Provide accurate registration information and use the app for university-related communication.'),
            ('Your account',
                'Keep your password private and do not use another person?s account. Contact your university administrator if you believe your account has been accessed without permission.'),
            ('Respectful participation',
                'Keep feedback and questions respectful. Do not submit unlawful, abusive, misleading, or private information about other people.'),
            ('Announcements and AI responses',
                'AI summaries and UniBot responses can be incomplete or inaccurate. Read the original announcement or source document and contact the responsible university office when you need confirmation.'),
            ('Questions',
                'Contact your university administrator if you need help with your account or have questions about using UniConnect.'),
          ];

    showDialog<void>(
      context: context,
      builder: (context) => Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: 480,
            maxHeight: MediaQuery.sizeOf(context).height * 0.8,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 12, 12),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppTheme.accent.withAlpha(45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(isPrivacy ? Icons.privacy_tip_outlined : Icons.description_outlined,
                          color: AppTheme.primary, size: 22),
                    ),
                    const SizedBox(width: 12),
                    Expanded(child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
                    IconButton(
                      tooltip: 'Close',
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(22, 20, 22, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(isPrivacy
                          ? 'Please read how UniConnect uses the information you share.'
                          : 'Please read these guidelines before creating an account.',
                          style: const TextStyle(color: AppTheme.textSecondary, height: 1.5)),
                      const SizedBox(height: 20),
                      for (final section in sections) ...[
                        Text(section.$1, style: const TextStyle(
                          color: AppTheme.textPrimary, fontWeight: FontWeight.w700, fontSize: 14)),
                        const SizedBox(height: 6),
                        Text(section.$2, style: const TextStyle(
                          color: AppTheme.textSecondary, height: 1.55, fontSize: 14)),
                        const SizedBox(height: 18),
                      ],
                    ],
                  ),
                ),
              ),
              const Divider(height: 1),
              Padding(
                padding: const EdgeInsets.all(16),
                child: SizedBox(
                  height: 48,
                  child: ElevatedButton(
                    onPressed: () => Navigator.pop(context),
                    child: const Text('Close'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _label(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(text,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600)),
      );

  Widget _textField(
    TextEditingController controller,
    String hint, {
    bool obscure = false,
    TextInputType? keyboardType,
    IconData? icon,
    Widget? suffix,
    String? Function(String?)? validator,
  }) =>
      TextFormField(
        controller: controller,
        obscureText: obscure,
        keyboardType: keyboardType,
        decoration: InputDecoration(
          hintText: hint,
          prefixIcon: icon == null ? null : Icon(icon, size: 20, color: AppTheme.textSecondary),
          suffixIcon: suffix,
        ),
        validator: validator,
      );
}
