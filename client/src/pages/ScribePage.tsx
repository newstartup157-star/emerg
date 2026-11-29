import React from 'react';
import { Link } from 'react-router-dom';
import {
  Microphone,
  DownloadSimple,
  Keyboard,
  SpeakerHigh,
  ClipboardText,
  ClockCounterClockwise,
  ShieldCheck,
  AppleLogo,
  WindowsLogo,
  ArrowLeft,
  Translate,
} from '@phosphor-icons/react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import type { UiLanguage } from '../i18n/translations';
import type { User } from '../lib/api';

interface Props {
  lang: UiLanguage;
  onToggleLang: () => void;
  user: User | null;
  onUserChange: (u: User | null) => void;
}

const DOWNLOAD_URL = '/downloads/scribe-main.zip';

export const ScribePage: React.FC<Props> = ({ lang, onToggleLang, user, onUserChange }) => {
  const hi = lang === 'hi';

  const features = [
    {
      icon: Keyboard,
      title: hi ? 'पुश-टू-टॉक' : 'Push-to-talk anywhere',
      body: hi
        ? 'मॉडिफायर की दबाए रखें, बोलें, छोड़ें — टेक्स्ट सीधे आपके खुले फ़ील्ड में पेस्ट हो जाता है।'
        : 'Hold a modifier key, speak, release. The transcript pastes straight into whatever field you are focused on.',
    },
    {
      icon: Translate,
      title: hi ? 'बहुभाषी डिक्टेशन' : 'Multi-language dictation',
      body: hi
        ? 'Whisper large-v3-turbo से हिंदी, अंग्रेज़ी और कई अन्य भाषाओं में तेज़ और सटीक लेखन।'
        : 'Whisper large-v3-turbo handles Hindi, English and many more languages with fast, accurate transcripts.',
    },
    {
      icon: SpeakerHigh,
      title: hi ? 'रीड-अलाउड' : 'Read aloud',
      body: hi
        ? 'चुना हुआ टेक्स्ट प्राकृतिक आवाज़ में सुनें — Microsoft Edge या Speechify आवाज़ों के साथ।'
        : 'Hear any selected text in natural voices, using free Microsoft Edge voices or Speechify.',
    },
    {
      icon: ClockCounterClockwise,
      title: hi ? 'ट्रांसक्रिप्ट हिस्ट्री' : 'Transcript history',
      body: hi
        ? 'हर ट्रांसक्रिप्ट सहेजा जाता है। फ़ील्ड छूट जाए तो आख़िरी टेक्स्ट दोबारा पेस्ट करें।'
        : 'Every transcript is kept. Missed the field? Paste the last one again with a single shortcut.',
    },
    {
      icon: ClipboardText,
      title: hi ? 'क्लिपबोर्ड सुरक्षित' : 'Clipboard preserved',
      body: hi
        ? 'पेस्ट के बाद आपका पुराना क्लिपबोर्ड वापस आ जाता है।'
        : 'Your existing clipboard is restored right after the paste.',
    },
    {
      icon: ShieldCheck,
      title: hi ? 'निजी और मुफ़्त' : 'Private and free',
      body: hi
        ? 'कोई अकाउंट नहीं, कोई टेलीमेट्री नहीं। MIT लाइसेंस, ओपन सोर्स।'
        : 'No account, no telemetry. Open source under the MIT licence.',
    },
  ];

  return (
    <div className="min-h-screen bg-transparent dark:bg-transparent text-[#2A1622] dark:text-[#FBF1F6] font-['Geist',sans-serif]">
      <Navbar lang={lang} onToggleLang={onToggleLang} user={user} onUserChange={onUserChange} />

      <main className="pt-28 pb-16 space-y-16">
        {/* Hero */}
        <section className="relative px-4 max-w-5xl mx-auto text-center space-y-6">
          <div className="blob blob-pink w-72 h-72 -top-8 left-0" />
          <div className="blob blob-lilac w-72 h-72 top-10 right-0" />
          <div className="blob blob-peach w-60 h-60 top-48 left-1/3" />

          <Link
            to="/"
            className="relative inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors"
          >
            <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
            {hi ? 'होम पर वापस' : 'Back to home'}
          </Link>

          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-[#C2557F] via-[#A23B66] to-[#7B3F8E] text-white flex items-center justify-center shadow-[0_18px_40px_-10px_rgba(162,59,102,0.55)] animate-float">
            <Microphone weight="fill" className="w-9 h-9" />
            <span className="absolute inset-0 rounded-3xl border-2 border-[#E58AAE]/60 acoustic-ring-1" />
            <span className="absolute inset-0 rounded-3xl border-2 border-[#B79CF0]/60 acoustic-ring-2" />
          </div>

          <h1 className="relative max-w-[720px] mx-auto text-4xl sm:text-6xl font-semibold leading-[1.05] [text-wrap:balance]">
            <span className="text-shine">{hi ? 'Scribe — बोलिए, और टेक्स्ट तैयार' : 'Scribe — speak it, and it types'}</span>
          </h1>

          <p className="relative max-w-[640px] mx-auto text-base sm:text-lg text-[#7A6371] dark:text-[#BCA3B1] leading-relaxed [text-wrap:pretty]">
            {hi
              ? 'मैक और विंडोज़ के लिए मुफ़्त पुश-टू-टॉक डिक्टेशन और रीड-अलाउड ऐप। General-ly के साथ आने वाला डेस्कटॉप साथी।'
              : 'A free push-to-talk dictation and read-aloud app for macOS and Windows. The desktop companion that ships with General-ly.'}
          </p>

          <div className="relative flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href={DOWNLOAD_URL}
              download
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] font-bold text-base px-7 py-3.5 shadow-[0_10px_28px_rgba(162,59,102,0.35)] hover:scale-[1.02] cursor-pointer"
            >
              <DownloadSimple weight="bold" className="w-5 h-5" />
              <span>{hi ? 'Scribe डाउनलोड करें (.zip)' : 'Download Scribe (.zip)'}</span>
            </a>
            <a
              href="https://github.com/avibrahms/scribe"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] font-semibold text-base px-6 py-3.5 hover:bg-[#F7E9EF] dark:hover:bg-[#32202E] transition-colors"
            >
              {hi ? 'GitHub पर देखें' : 'View on GitHub'}
            </a>
          </div>
        </section>

        {/* Features */}
        <section className="px-4 max-w-5xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-3xl sm:text-4xl font-semibold [text-wrap:balance]">
              {hi ? 'छोटा ऐप, बड़ा काम' : 'Small app. Big difference.'}
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f, i) => (
              <div
                key={f.title}
                style={{ animationDelay: `${i * 70}ms` }}
                className="animate-fade-up rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-6 space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-[#F9E4EC] dark:bg-[#3C2237] text-[#A23B66] dark:text-[#E58AAE] flex items-center justify-center">
                  <f.icon weight="bold" className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold">{f.title}</h3>
                <p className="text-sm text-[#7A6371] dark:text-[#BCA3B1] leading-relaxed [text-wrap:pretty]">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Install */}
        <section className="px-4 max-w-5xl mx-auto space-y-6">
          <h2 className="text-3xl sm:text-4xl font-semibold text-center">{hi ? 'इंस्टॉल कैसे करें' : 'How to install'}</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 font-bold">
                <AppleLogo weight="fill" className="w-5 h-5 text-[#A23B66] dark:text-[#E58AAE]" /> macOS 12+
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#7A6371] dark:text-[#BCA3B1]">
                <li>{hi ? 'ZIP एक्सट्रैक्ट करें और टर्मिनल में फ़ोल्डर खोलें।' : 'Unzip the download and open the folder in Terminal.'}</li>
                <li>
                  {hi ? 'चलाएँ:' : 'Run:'}{' '}
                  <code className="px-1.5 py-0.5 rounded-md bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] font-mono text-xs">./install.sh</code>
                </li>
                <li>
                  {hi ? 'अपनी मुफ़्त Groq API key पेस्ट करें (console.groq.com/keys)।' : 'Paste your free Groq API key (console.groq.com/keys).'}
                </li>
                <li>{hi ? 'Input Monitoring, Accessibility और Microphone की अनुमति दें।' : 'Grant Input Monitoring, Accessibility and Microphone once.'}</li>
              </ol>
            </div>
            <div className="rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 font-bold">
                <WindowsLogo weight="fill" className="w-5 h-5 text-[#7B3F8E] dark:text-[#C9A8F5]" /> Windows 10 / 11
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#7A6371] dark:text-[#BCA3B1]">
                <li>{hi ? 'Python 3.11+ इंस्टॉल करें (PATH में जोड़ें)।' : 'Install Python 3.11+ and tick “Add python.exe to PATH”.'}</li>
                <li>{hi ? 'ZIP एक्सट्रैक्ट करें।' : 'Extract the ZIP, for example to C:\\Scribe.'}</li>
                <li>
                  {hi ? 'डबल-क्लिक करें:' : 'Double-click'}{' '}
                  <code className="px-1.5 py-0.5 rounded-md bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] font-mono text-xs">install.bat</code>
                </li>
                <li>{hi ? 'Groq API key पेस्ट करें — ट्रे में माइक आइकन दिखेगा।' : 'Paste your Groq API key. The mic icon appears in the tray.'}</li>
              </ol>
            </div>
          </div>
          <p className="text-center text-xs text-[#7A6371] dark:text-[#BCA3B1]">
            {hi
              ? 'Scribe आपके कंप्यूटर पर चलने वाला डेस्कटॉप ऐप है, इसलिए यह इस वेबसाइट के सर्वर पर नहीं चलता।'
              : 'Scribe is a desktop app that runs on your own computer, not on the website server.'}
          </p>
        </section>
      </main>

      <Footer lang={lang} />
    </div>
  );
};
