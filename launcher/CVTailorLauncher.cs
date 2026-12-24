using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace CVTailorLauncher
{
    public class LauncherForm : Form
    {
        private const string AppUrl = "http://localhost:3000";
        private const string HealthUrl = "http://127.0.0.1:3000/api/health";

        private readonly string _projectDir;
        private Process _serverProcess;
        private bool _externalServerDetected;
        private bool _isClosing;

        private Label _statusBadge;
        private Label _statusText;
        private Label _modeLabel;
        private Button _openBtn;
        private Button _restartBtn;
        private Button _stopBtn;
        private TextBox _logBox;
        private NotifyIcon _trayIcon;

        public LauncherForm(string projectDir)
        {
            _projectDir = projectDir;
            InitializeUi();
            Shown += async (s, e) => await StartOrAttachAsync();
            FormClosing += OnFormClosingHandler;
        }

        private void InitializeUi()
        {
            Text = "CV Tailor";
            Size = new Size(440, 310);
            MinimumSize = new Size(440, 310);
            MaximumSize = new Size(440, 310);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(250, 250, 250);
            ForeColor = Color.FromArgb(9, 9, 11);
            Font = new Font("Segoe UI", 9F, FontStyle.Regular);
            MaximizeBox = false;

            try
            {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch { }

            // Header bar
            var header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 58,
                BackColor = Color.FromArgb(9, 9, 11),
                Padding = new Padding(16, 10, 16, 10)
            };

            var titleLbl = new Label
            {
                Text = "CV Tailor",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 12F, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(16, 10)
            };

            var subLbl = new Label
            {
                Text = "Optimizador ATS local  |  http://localhost:3000",
                ForeColor = Color.FromArgb(161, 161, 170),
                Font = new Font("Segoe UI", 8.5F, FontStyle.Regular),
                AutoSize = true,
                Location = new Point(16, 33)
            };

            header.Controls.Add(titleLbl);
            header.Controls.Add(subLbl);
            Controls.Add(header);

            // Status card
            var statusCard = new Panel
            {
                Location = new Point(16, 72),
                Size = new Size(392, 64),
                BackColor = Color.White,
                BorderStyle = BorderStyle.FixedSingle
            };

            _statusBadge = new Label
            {
                Text = "INICIANDO",
                BackColor = Color.FromArgb(244, 244, 245),
                ForeColor = Color.FromArgb(39, 39, 42),
                Font = new Font("Segoe UI", 7.5F, FontStyle.Bold),
                AutoSize = true,
                Padding = new Padding(6, 2, 6, 2),
                Location = new Point(12, 10)
            };

            _modeLabel = new Label
            {
                Text = "",
                ForeColor = Color.FromArgb(113, 113, 122),
                Font = new Font("Segoe UI", 7.5F, FontStyle.Regular),
                AutoSize = true,
                Location = new Point(110, 12)
            };

            _statusText = new Label
            {
                Text = "Verificando servidor local...",
                ForeColor = Color.FromArgb(24, 24, 27),
                Font = new Font("Segoe UI", 9F, FontStyle.Regular),
                AutoSize = false,
                Size = new Size(368, 22),
                Location = new Point(12, 34)
            };

            statusCard.Controls.Add(_statusBadge);
            statusCard.Controls.Add(_modeLabel);
            statusCard.Controls.Add(_statusText);
            Controls.Add(statusCard);

            // Buttons row
            _openBtn = new Button
            {
                Text = "Abrir en navegador",
                Location = new Point(16, 146),
                Size = new Size(156, 32),
                BackColor = Color.FromArgb(9, 9, 11),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 8.5F, FontStyle.Bold),
                Enabled = false,
                Cursor = Cursors.Hand
            };
            _openBtn.FlatAppearance.BorderSize = 0;
            _openBtn.Click += (s, e) => OpenBrowser();

            _restartBtn = new Button
            {
                Text = "Reiniciar",
                Location = new Point(180, 146),
                Size = new Size(92, 32),
                BackColor = Color.White,
                ForeColor = Color.FromArgb(24, 24, 27),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 8.5F, FontStyle.Regular),
                Enabled = false,
                Cursor = Cursors.Hand
            };
            _restartBtn.FlatAppearance.BorderColor = Color.FromArgb(212, 212, 216);
            _restartBtn.Click += async (s, e) => await RestartServerAsync();

            _stopBtn = new Button
            {
                Text = "Detener y salir",
                Location = new Point(280, 146),
                Size = new Size(128, 32),
                BackColor = Color.White,
                ForeColor = Color.FromArgb(159, 18, 57),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 8.5F, FontStyle.Regular),
                Cursor = Cursors.Hand
            };
            _stopBtn.FlatAppearance.BorderColor = Color.FromArgb(253, 164, 175);
            _stopBtn.Click += (s, e) =>
            {
                _isClosing = true;
                Close();
            };

            Controls.Add(_openBtn);
            Controls.Add(_restartBtn);
            Controls.Add(_stopBtn);

            // Compact log box
            _logBox = new TextBox
            {
                Location = new Point(16, 188),
                Size = new Size(392, 68),
                Multiline = true,
                ReadOnly = true,
                ScrollBars = ScrollBars.Vertical,
                BackColor = Color.FromArgb(24, 24, 27),
                ForeColor = Color.FromArgb(212, 212, 216),
                Font = new Font("Consolas", 8F),
                BorderStyle = BorderStyle.FixedSingle
            };
            Controls.Add(_logBox);

            // System tray icon for minimizing cleanly
            var trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add("Abrir CV Tailor", null, (s, e) => OpenBrowser());
            trayMenu.Items.Add("Mostrar ventana", null, (s, e) => RestoreFromTray());
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add("Detener y salir", null, (s, e) =>
            {
                _isClosing = true;
                Close();
            });

            _trayIcon = new NotifyIcon
            {
                Text = "CV Tailor (http://localhost:3000)",
                Icon = Icon ?? SystemIcons.Application,
                ContextMenuStrip = trayMenu,
                Visible = true
            };
            _trayIcon.DoubleClick += (s, e) => RestoreFromTray();

            Resize += (s, e) =>
            {
                if (WindowState == FormWindowState.Minimized)
                {
                    Hide();
                    _trayIcon.ShowBalloonTip(
                        1800,
                        "CV Tailor sigue activo",
                        "Minimizado en la bandeja del sistema (http://localhost:3000).",
                        ToolTipIcon.None
                    );
                }
            };
        }

        private void RestoreFromTray()
        {
            Show();
            WindowState = FormWindowState.Normal;
            Activate();
        }

        private void AppendLog(string line)
        {
            if (string.IsNullOrWhiteSpace(line) || IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action<string>(AppendLog), line); } catch { }
                return;
            }
            _logBox.AppendText(line.TrimEnd() + Environment.NewLine);
        }

        private void SetStatus(string badge, Color badgeBg, Color badgeFg, string message, string modeText = null)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action(() => SetStatus(badge, badgeBg, badgeFg, message, modeText))); } catch { }
                return;
            }
            _statusBadge.Text = badge;
            _statusBadge.BackColor = badgeBg;
            _statusBadge.ForeColor = badgeFg;
            _statusText.Text = message;
            if (modeText != null) _modeLabel.Text = modeText;
        }

        private static bool CheckHealth(int timeoutMs = 1200)
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(HealthUrl);
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                using (var resp = (HttpWebResponse)req.GetResponse())
                {
                    return (int)resp.StatusCode == 200;
                }
            }
            catch
            {
                return false;
            }
        }

        private string FindNodeExecutable()
        {
            var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates =
            {
                Path.Combine(localAppData, @"Programs\nodejs\node.exe"),
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe"
            };

            foreach (var c in candidates)
            {
                if (File.Exists(c)) return c;
            }

            var envPath = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (var dir in envPath.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                var full = Path.Combine(dir.Trim(), "node.exe");
                if (File.Exists(full)) return full;
            }

            return null;
        }

        private bool IsProductionBuildUpToDate()
        {
            var buildIdPath = Path.Combine(_projectDir, ".next", "BUILD_ID");
            if (!File.Exists(buildIdPath)) return false;

            DateTime buildTime = File.GetLastWriteTimeUtc(buildIdPath);
            string[] watchDirs = { Path.Combine(_projectDir, "src"), Path.Combine(_projectDir, "prisma") };
            foreach (var dir in watchDirs)
            {
                if (!Directory.Exists(dir)) continue;
                foreach (var file in Directory.GetFiles(dir, "*.*", SearchOption.AllDirectories))
                {
                    if (file.EndsWith(".db") || file.EndsWith(".db-journal")) continue;
                    if (File.GetLastWriteTimeUtc(file) > buildTime)
                    {
                        return false;
                    }
                }
            }
            return true;
        }

        private async Task StartOrAttachAsync()
        {
            _openBtn.Enabled = false;
            _restartBtn.Enabled = false;

            if (await Task.Run(() => CheckHealth(1200)))
            {
                _externalServerDetected = true;
                SetStatus(
                    "ACTIVO",
                    Color.FromArgb(236, 253, 245),
                    Color.FromArgb(6, 95, 70),
                    "CV Tailor ya estaba corriendo en http://localhost:3000",
                    "Instancia existente"
                );
                AppendLog("[OK] Servidor detectado en http://localhost:3000.");
                _openBtn.Enabled = true;
                _restartBtn.Enabled = false;
                OpenBrowser();
                return;
            }

            string nodeExe = FindNodeExecutable();
            if (string.IsNullOrEmpty(nodeExe))
            {
                SetStatus(
                    "ERROR",
                    Color.FromArgb(255, 241, 242),
                    Color.FromArgb(159, 18, 57),
                    "No se encontró node.exe en el equipo.",
                    ""
                );
                AppendLog("[ERROR] Instala Node.js LTS o verifica que node.exe esté en PATH.");
                return;
            }

            string nextBin = Path.Combine(_projectDir, "node_modules", "next", "dist", "bin", "next");
            if (!File.Exists(nextBin))
            {
                SetStatus(
                    "ERROR",
                    Color.FromArgb(255, 241, 242),
                    Color.FromArgb(159, 18, 57),
                    "Faltan dependencias (node_modules/next).",
                    ""
                );
                AppendLog("[ERROR] Ejecuta 'npm install' en la carpeta del proyecto.");
                return;
            }

            bool useProd = IsProductionBuildUpToDate();
            string nextCmd = useProd ? "start" : "dev";
            string modeLabel = useProd ? "Modo producción (rápido)" : "Modo desarrollo";

            SetStatus(
                "INICIANDO",
                Color.FromArgb(254, 243, 199),
                Color.FromArgb(146, 64, 14),
                "Levantando servidor Next.js en puerto 3000...",
                modeLabel
            );
            AppendLog("[INFO] Node: " + nodeExe);
            AppendLog("[INFO] Iniciando: next " + nextCmd + " -p 3000");

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = nodeExe,
                    Arguments = "\"" + nextBin + "\" " + nextCmd + " -p 3000",
                    WorkingDirectory = _projectDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true
                };

                string nodeDir = Path.GetDirectoryName(nodeExe);
                string currentPath = Environment.GetEnvironmentVariable("PATH") ?? "";
                if (!string.IsNullOrEmpty(nodeDir) && !currentPath.Contains(nodeDir))
                {
                    psi.EnvironmentVariables["PATH"] = nodeDir + ";" + currentPath;
                }

                _serverProcess = new Process { StartInfo = psi, EnableRaisingEvents = true };
                _serverProcess.OutputDataReceived += (s, e) => { if (e.Data != null) AppendLog(e.Data); };
                _serverProcess.ErrorDataReceived += (s, e) => { if (e.Data != null) AppendLog(e.Data); };
                _serverProcess.Start();
                _serverProcess.BeginOutputReadLine();
                _serverProcess.BeginErrorReadLine();
            }
            catch (Exception ex)
            {
                SetStatus(
                    "ERROR",
                    Color.FromArgb(255, 241, 242),
                    Color.FromArgb(159, 18, 57),
                    "Error al iniciar Node.js: " + ex.Message,
                    ""
                );
                AppendLog("[ERROR] " + ex.Message);
                return;
            }

            bool ready = await Task.Run(() =>
            {
                for (int i = 0; i < 60; i++)
                {
                    if (_isClosing) return false;
                    if (_serverProcess != null && _serverProcess.HasExited) return false;
                    if (CheckHealth(800)) return true;
                    Thread.Sleep(450);
                }
                return false;
            });

            if (ready)
            {
                _externalServerDetected = false;
                SetStatus(
                    "ACTIVO",
                    Color.FromArgb(236, 253, 245),
                    Color.FromArgb(6, 95, 70),
                    "CV Tailor activo en http://localhost:3000",
                    modeLabel
                );
                AppendLog("[OK] Servidor listo. Abriendo navegador...");
                _openBtn.Enabled = true;
                _restartBtn.Enabled = true;
                OpenBrowser();
            }
            else if (!_isClosing)
            {
                SetStatus(
                    "ERROR",
                    Color.FromArgb(255, 241, 242),
                    Color.FromArgb(159, 18, 57),
                    "El servidor no respondió en puerto 3000. Revisa el registro.",
                    ""
                );
                _restartBtn.Enabled = true;
            }
        }

        private async Task RestartServerAsync()
        {
            StopManagedServer();
            AppendLog("[INFO] Reiniciando servidor...");
            await Task.Delay(500);
            await StartOrAttachAsync();
        }

        private void OpenBrowser()
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = AppUrl,
                    UseShellExecute = true
                });
            }
            catch (Exception ex)
            {
                AppendLog("[WARN] No se pudo abrir el navegador: " + ex.Message);
            }
        }

        private void StopManagedServer()
        {
            if (_externalServerDetected || _serverProcess == null) return;
            try
            {
                if (!_serverProcess.HasExited)
                {
                    int pid = _serverProcess.Id;
                    var killer = new ProcessStartInfo
                    {
                        FileName = "taskkill.exe",
                        Arguments = "/PID " + pid + " /T /F",
                        UseShellExecute = false,
                        CreateNoWindow = true
                    };
                    using (var p = Process.Start(killer))
                    {
                        if (p != null) p.WaitForExit(3000);
                    }
                }
            }
            catch { }
            finally
            {
                try { _serverProcess.Dispose(); } catch { }
                _serverProcess = null;
            }
        }

        private void OnFormClosingHandler(object sender, FormClosingEventArgs e)
        {
            _isClosing = true;
            StopManagedServer();
            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            bool createdNew;
            using (var mutex = new Mutex(true, "CVTailorLauncherSingleInstance", out createdNew))
            {
                if (!createdNew)
                {
                    try
                    {
                        Process.Start(new ProcessStartInfo
                        {
                            FileName = "http://localhost:3000",
                            UseShellExecute = true
                        });
                    }
                    catch { }
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);

                string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
                if (!File.Exists(Path.Combine(baseDir, "package.json")))
                {
                    // Fallback if exe is moved to launcher/ subfolder
                    DirectoryInfo parentDir = Directory.GetParent(baseDir);
                    string parent = parentDir != null ? parentDir.FullName : null;
                    if (!string.IsNullOrEmpty(parent) && File.Exists(Path.Combine(parent, "package.json")))
                    {
                        baseDir = parent;
                    }
                    else
                    {
                        MessageBox.Show(
                            "Coloca 'CV Tailor.exe' dentro de la carpeta del proyecto (junto a package.json) o crea un acceso directo hacia él.",
                            "CV Tailor",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Warning
                        );
                        return;
                    }
                }

                Application.Run(new LauncherForm(baseDir));
            }
        }
    }
}
