import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../services/api_service.dart';

class RegistrationProofCard extends StatefulWidget {
  final bool approved;
  final VoidCallback? onVerified;
  const RegistrationProofCard({super.key, required this.approved, this.onVerified});

  @override
  State<RegistrationProofCard> createState() => _RegistrationProofCardState();
}

class _RegistrationProofCardState extends State<RegistrationProofCard> {
  final _picker = ImagePicker();
  late bool _approved = widget.approved;
  bool _submitted = false;
  bool _busy = true;
  Uint8List? _photo;
  String? _error;

  @override
  void initState() {
    super.initState();
    _refresh(recoverPhoto: true);
  }

  void _apply(Map<String, dynamic> result) {
    _approved = result['verified'] == true;
    _submitted = result['submittedAt'] != null;
  }

  Future<void> _refresh({bool recoverPhoto = false}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await ApiService.registrationProof();
      if (!mounted) return;
      setState(() => _apply(result));
      if (recoverPhoto &&
          !kIsWeb &&
          defaultTargetPlatform == TargetPlatform.android) {
        final lost = await _picker.retrieveLostData();
        if (lost.exception != null) throw lost.exception!;
        final files = lost.files;
        if (files != null && files.isNotEmpty) await _preview(files.first);
      }
    } catch (error) {
      if (mounted)
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _preview(XFile file) async {
    if (await file.length() > 8 * 1024 * 1024)
      throw Exception('Choose a JPEG that is 8 MB or smaller.');
    final bytes = await file.readAsBytes();
    if (bytes.length < 3 ||
        bytes[0] != 255 ||
        bytes[1] != 216 ||
        bytes[2] != 255) {
      throw Exception('Choose a JPEG photo (.jpg or .jpeg).');
    }
    if (mounted) setState(() => _photo = bytes);
  }

  Future<void> _pick(ImageSource source) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final file = await _picker.pickImage(
          source: source,
          maxWidth: 2400,
          maxHeight: 2400,
          imageQuality: 90,
          requestFullMetadata: false);
      if (file != null) await _preview(file);
    } catch (error) {
      if (mounted)
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    final photo = _photo;
    if (photo == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await ApiService.registrationProof(jpeg: photo);
      if (mounted) {
        setState(() {
          _apply(result);
          _photo = null;
        });
        if (_approved) widget.onVerified?.call();
      }
    } catch (error) {
      if (mounted)
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canTakePhoto = kIsWeb ||
        defaultTargetPlatform == TargetPlatform.android ||
        defaultTargetPlatform == TargetPlatform.iOS;
    final photo = _photo;
    return Card(
        child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Expanded(
                      child: Text('Campus verification',
                          style: Theme.of(context).textTheme.titleMedium)),
                  IconButton(
                      tooltip: 'Refresh verification status',
                      onPressed: _busy ? null : () => _refresh(),
                      icon: const Icon(Icons.refresh)),
                ]),
                Text(_approved
                    ? (_submitted
                        ? 'Verified. COR photo on file.'
                        : 'Verified. You can add your COR photo below.')
                    : _submitted
                        ? 'COR on file. Submit a clear photo for automatic verification.'
                        : 'A COR photo is required.'),
                const SizedBox(height: 8),
                const Text(
                    'Upload a clear photo of your Certificate of Registration. Your account is verified automatically when the certificate heading and your student ID can be read and matched.'),
                const SizedBox(height: 8),
                Wrap(spacing: 8, children: [
                  if (canTakePhoto)
                    OutlinedButton.icon(
                        onPressed:
                            _busy ? null : () => _pick(ImageSource.camera),
                        icon: const Icon(Icons.photo_camera_outlined),
                        label: const Text('Take photo')),
                  OutlinedButton.icon(
                      onPressed:
                          _busy ? null : () => _pick(ImageSource.gallery),
                      icon: const Icon(Icons.photo_library_outlined),
                      label: const Text('Choose JPEG')),
                ]),
                if (photo != null) ...[
                  Image.memory(photo,
                      height: 220,
                      fit: BoxFit.contain,
                      errorBuilder: (context, error, stackTrace) => const Text(
                          'Preview unavailable. Choose another photo.')),
                  FilledButton(
                      onPressed: _busy ? null : _submit,
                      child: Text(_submitted
                          ? 'Replace COR photo'
                          : 'Submit COR photo')),
                ],
                if (_busy) const LinearProgressIndicator(),
                if (_error != null)
                  Text(_error!,
                      style: TextStyle(
                          color: Theme.of(context).colorScheme.error)),
              ],
            )));
  }
}
