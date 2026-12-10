// "Vigia Global.exe": o botão de abrir da pasta portátil do Vigia (montada por ferramentas/gerar-pacote.js).
// Compilado com o csc do .NET Framework 4 que vem no Windows (C# 5: nada de $"" nem ?.).
// Só faz UMA coisa: roda "app\node.exe app\abrir.js" da própria pasta (abrir.js liga o motor e abre a janela).
// De propósito NÃO instala, NÃO copia nada, NÃO cria atalho, NÃO liga com o Windows, NÃO para processo e NÃO leva
// nada embutido. O lançador antigo (de 17/11/2026) fazia tudo isso e o Kaspersky achou que era cavalo de troia.
// Com "--sem-janela" (num atalho), só liga o motor.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Vigia Global")]
[assembly: AssemblyDescription("Abre o Vigia Global: portal de notícias do mundo num globo")]
[assembly: AssemblyCompany("Vigia Global (projeto pessoal)")]
[assembly: AssemblyProduct("Vigia Global")]
[assembly: AssemblyCopyright("Projeto pessoal, código aberto: github.com/Ogfreitas/VIGIAGLOBAL")]
[assembly: AssemblyVersion("2.0.0.0")]
[assembly: AssemblyFileVersion("2.0.0.0")]

static class Lancador {
  [STAThread]
  static int Main(string[] args) {
    string app = Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location), "app");
    string node = Path.Combine(app, "node.exe"), abrir = Path.Combine(app, "abrir.js");
    if (!File.Exists(node) || !File.Exists(abrir)) {
      MessageBox.Show("Não achei a pasta \"app\" ao lado deste programa.\n\n" +
        "Se você abriu direto de dentro do VigiaGlobal.zip: clique com o botão direito no .zip, escolha \"Extrair tudo\" " +
        "e abra o Vigia Global.exe da pasta que aparecer.\n\nSe copiou só o .exe: copie a pasta \"VigiaGlobal\" inteira.",
        "Vigia Global", MessageBoxButtons.OK, MessageBoxIcon.Information);
      return 1;
    }
    ProcessStartInfo ps = new ProcessStartInfo();
    ps.FileName = node;
    ps.Arguments = "\"" + abrir + "\"" + (Array.IndexOf(args, "--sem-janela") >= 0 ? " --sem-janela" : "");
    ps.WorkingDirectory = app;
    ps.UseShellExecute = false;
    ps.CreateNoWindow = true;          // o node.exe é de console: sem isso pisca uma janela preta
    Process.Start(ps);
    return 0;
  }
}
