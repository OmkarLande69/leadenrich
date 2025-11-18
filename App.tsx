import React, { useState, useCallback, useRef, useEffect } from 'react';
import { FileUpload } from './components/FileUpload';
import { StatusIndicator } from './components/StatusIndicator';
import { SuccessView } from './components/SuccessView';
import { FileInfo } from './components/FileInfo';
import type { Status } from './types';
import { LogoIcon } from './components/Icons';

// IMPORTANT: Replace this with your actual n8n webhook URL.
// Note: Test webhooks (containing "/webhook-test/") are only active for a short time
// after you click "Listen for test event" in n8n. For a permanent URL,
// you must activate your workflow and use the production webhook URL.

const N8N_WEBHOOK_URL = 'https://droiconversion.app.n8n.cloud/webhook/0b718996-d7ad-492e-bdc0-cef04efa84ce';
//const N8N_WEBHOOK_URL = 'https://webhook.latenode.com/55924/dev/480c1596-0b67-4f9e-8522-7e0fdc0f14e4';


const Header = () => (
  <header className="bg-white/5 dark:bg-background-dark/50 border-b border-slate-200/10 dark:border-slate-800/50 backdrop-blur-sm sticky top-0 z-10">
    <div className="container mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between h-16">
        <div className="flex items-center gap-3">
          <LogoIcon className="h-8 w-8 text-primary" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Lead Enrich</h1>
        </div>
      </div>
    </div>
  </header>
);

const Footer = () => (
  <footer className="bg-white/5 dark:bg-background-dark/50 border-t border-slate-200/10 dark:border-slate-800/50">
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
      <p>© 2025 Get Enriched. All rights reserved.</p>
    </div>
  </footer>
);


export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [enrichedBlob, setEnrichedBlob] = useState<Blob | null>(null);
  const processingIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    // Cleanup interval on component unmount
    return () => {
      if (processingIntervalRef.current) {
        clearInterval(processingIntervalRef.current);
      }
    };
  }, []);

  const handleFileSelect = useCallback((selectedFile: File | null) => {
    if (selectedFile) {
      const allowedExtensions = ['.csv', '.xls', '.xlsx'];
      const fileExtension = selectedFile.name.slice(selectedFile.name.lastIndexOf('.'));

      if (allowedExtensions.includes(fileExtension.toLowerCase())) {
        setFile(selectedFile);
        setError(null);
        setStatus('idle');
      } else {
        setError('Invalid file type. Please upload a CSV, XLS, or XLSX file.');
        setFile(null);
      }
    }
  }, []);

  const resetState = () => {
    setFile(null);
    setStatus('idle');
    setError(null);
    setDisplayProgress(0);
    setEnrichedBlob(null);
    if (processingIntervalRef.current) {
      clearInterval(processingIntervalRef.current);
    }
  };
  
  const handleSubmit = async () => {
    if (!file) return;

    setStatus('uploading');
    setError(null);
    setDisplayProgress(0);
    setEnrichedBlob(null);
    if (processingIntervalRef.current) {
      clearInterval(processingIntervalRef.current);
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', N8N_WEBHOOK_URL, true);
        xhr.responseType = 'blob';

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const percentComplete = (e.loaded / e.total) * 100;
            // Scale upload progress to the first 90% of the bar
            setDisplayProgress(Math.round(percentComplete * 0.9));
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            // Upload complete, start fake progress for backend processing
            setDisplayProgress(90);
            processingIntervalRef.current = window.setInterval(() => {
                setDisplayProgress(prev => Math.min(prev + 1, 99));
            }, 500); // Slowly increment towards 99%
            resolve(xhr.response);
          } else {
            const reader = new FileReader();
            reader.onloadend = () => {
                let errorText = reader.result as string;
                let finalError = `Server responded with status ${xhr.status}.`;
                if (errorText) {
                    try {
                        const jsonError = JSON.parse(errorText);
                        finalError = `Error from server: ${jsonError.message || 'Unknown error'}`;
                    } catch (e) {
                        finalError = errorText.length < 200 ? errorText : `Server responded with status ${xhr.status}.`;
                    }
                }
                if (xhr.status === 404) finalError += " Check your webhook URL and that the workflow is active.";
                reject(new Error(finalError));
            };
            reader.onerror = () => reject(new Error(`Upload failed with status: ${xhr.status}.`));
            reader.readAsText(xhr.response);
          }
        };
        
        xhr.onerror = () => {
            reject(new Error('Upload failed due to a network or CORS issue. Please ensure your n8n webhook is configured to accept requests from this origin. Check the browser console (F12) for more details.'));
        };

        xhr.send(formData);
      });

      // File received, clear processing interval and show completion
      if (processingIntervalRef.current) {
        clearInterval(processingIntervalRef.current);
      }
      setDisplayProgress(100);

      setTimeout(() => {
        setEnrichedBlob(blob);
        setStatus('success');
      }, 300); // Short delay to show 100%

    } catch (err) {
      if (processingIntervalRef.current) {
        clearInterval(processingIntervalRef.current);
      }
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(errorMessage);
      setStatus('error');
    }
  };

  const renderContent = () => {
    switch (status) {
      case 'uploading':
        return <StatusIndicator progress={displayProgress} />;
      case 'success':
        return <SuccessView enrichedBlob={enrichedBlob} onReset={resetState} />;
      case 'idle':
      case 'error':
      default:
        return (
          <>
            <div className="max-w-xl mx-auto text-center">
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">Upload Your Lead List</h2>
              <p className="mt-4 text-lg text-slate-600 dark:text-slate-400">Drag and drop your file or simply upload from your device.</p>
            </div>
            <div className="mt-10 max-w-2xl mx-auto">
              <FileUpload onFileSelect={handleFileSelect} />
              
              {error && (
                <div className="mt-6 p-4 bg-red-900/20 border border-red-500/30 rounded-lg text-red-300 text-left">
                  <h4 className="font-bold mb-2 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl">error</span>
                    Upload Failed
                  </h4>
                  <p className="text-sm text-red-300/90">{error}</p>
                  {error.includes('CORS') && (
                    <div className="text-xs mt-3 pt-3 border-t border-red-500/20">
                      <p className="font-semibold text-red-300/90">How to fix CORS issues in n8n:</p>
                      <ul className="list-disc list-inside mt-1 space-y-1 text-red-300/70">
                        <li>Open your workflow and select the Webhook node.</li>
                        <li>Go to the 'Options' tab and set 'Response For' to 'Preflight (OPTIONS) Request'.</li>
                        <li>Connect a 'Respond to Webhook' node to handle the OPTIONS request.</li>
                        <li>In the 'Respond to Webhook' node, set 'Response Code' to `200`.</li>
                        <li>Under 'Response Headers', add a header with name `Access-Control-Allow-Origin` and value `*`.</li>
                      </ul>
                       <p className="mt-2 text-red-300/70">For production, replace `*` with this application's URL for better security.</p>
                    </div>
                  )}
                </div>
              )}

              {file && !error && <FileInfo file={file} onClear={() => setFile(null)} />}
              <div className="mt-8 flex justify-center">
                 {status === 'error' ? (
                    <button
                        type="button"
                        onClick={resetState}
                        className="flex items-center justify-center gap-2 w-full sm:w-auto rounded-lg text-sm font-semibold py-3 px-6 bg-primary text-white hover:bg-primary/90 transition-colors shadow-md"
                    >
                        Try Again
                    </button>
                ) : (
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={!file}
                      className="flex items-center justify-center gap-2 w-full sm:w-auto rounded-lg text-sm font-semibold py-3 px-6 bg-primary text-white hover:bg-primary/90 transition-colors shadow-md disabled:bg-slate-600 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      Enrich Leads
                    </button>
                )}
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {renderContent()}
      </main>
      <Footer />
    </div>
  );
}