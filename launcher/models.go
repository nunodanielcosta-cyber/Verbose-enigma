package main

// Descarrega os modelos Whisper para a pasta models/ ao lado do OtoDita.exe,
// para a transcrição funcionar sem internet (ex.: rede hospitalar que bloqueia o Hugging Face).

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Modelos disponíveis no OtoDita (iguais às opções das Definições).
var knownModels = []string{"onnx-community/whisper-base", "onnx-community/whisper-small"}

// Ficheiros ONNX usados pelo OtoDita: CPU (q8) e GPU (encoder fp32 + decoder q4).
var neededOnnx = map[string]bool{
	"onnx/encoder_model_quantized.onnx":        true,
	"onnx/decoder_model_merged_quantized.onnx": true,
	"onnx/encoder_model.onnx":                  true,
	"onnx/decoder_model_merged_q4.onnx":        true,
}

var hfBase = "https://huggingface.co"

func init() {
	// permite apontar para um espelho interno (ou para testes)
	if v := os.Getenv("OTODITA_HF_BASE"); v != "" {
		hfBase = strings.TrimRight(v, "/")
	}
}

func modelsDir() string {
	if d := os.Getenv("OTODITA_MODELS"); d != "" {
		return d
	}
	exe, err := os.Executable()
	if err == nil {
		d := filepath.Join(filepath.Dir(exe), "models")
		if os.MkdirAll(d, 0o755) == nil {
			if f, err := os.CreateTemp(d, ".w"); err == nil {
				f.Close()
				os.Remove(f.Name())
				return d
			}
		}
	}
	base, _ := os.UserCacheDir()
	d := filepath.Join(base, "OtoDita", "models")
	_ = os.MkdirAll(d, 0o755)
	return d
}

type dlStatus struct {
	Running  bool    `json:"running"`
	Model    string  `json:"model"`
	File     string  `json:"file"`
	Done     int64   `json:"done"`
	Total    int64   `json:"total"`
	Files    int     `json:"files"`
	FileNo   int     `json:"fileNo"`
	Error    string  `json:"error,omitempty"`
	Finished bool    `json:"finished"`
	Percent  float64 `json:"percent"`
}

var (
	dlMu    sync.Mutex
	dlState dlStatus
)

func setStatus(f func(s *dlStatus)) {
	dlMu.Lock()
	f(&dlState)
	if dlState.Total > 0 {
		dlState.Percent = float64(dlState.Done) * 100 / float64(dlState.Total)
	}
	dlMu.Unlock()
}

func getStatus() dlStatus {
	dlMu.Lock()
	defer dlMu.Unlock()
	return dlState
}

// listFiles pergunta ao Hugging Face que ficheiros o modelo tem e escolhe os necessários.
func listFiles(client *http.Client, repo string) ([]string, error) {
	res, err := client.Get(hfBase + "/api/models/" + repo)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("Hugging Face respondeu %d para %s", res.StatusCode, repo)
	}
	var info struct {
		Siblings []struct {
			Name string `json:"rfilename"`
		} `json:"siblings"`
	}
	if err := json.NewDecoder(res.Body).Decode(&info); err != nil {
		return nil, err
	}
	var files []string
	for _, s := range info.Siblings {
		n := s.Name
		root := !strings.Contains(n, "/")
		if root && (strings.HasSuffix(n, ".json") || strings.HasSuffix(n, ".txt")) {
			files = append(files, n)
			continue
		}
		// ficheiros ONNX necessários e respetivos dados externos (…onnx_data)
		if neededOnnx[n] || (strings.HasSuffix(n, "_data") && neededOnnx[strings.TrimSuffix(n, "_data")]) {
			files = append(files, n)
		}
	}
	if len(files) == 0 {
		return nil, errors.New("não foram encontrados ficheiros para " + repo)
	}
	return files, nil
}

// headSize devolve o tamanho de um ficheiro remoto (para mostrar progresso).
func headSize(client *http.Client, url string) int64 {
	req, _ := http.NewRequest(http.MethodHead, url, nil)
	res, err := client.Do(req)
	if err != nil {
		return 0
	}
	res.Body.Close()
	if res.ContentLength > 0 {
		return res.ContentLength
	}
	return 0
}

type progressWriter struct {
	w  io.Writer
	on func(n int64)
}

func (p *progressWriter) Write(b []byte) (int, error) {
	n, err := p.w.Write(b)
	p.on(int64(n))
	return n, err
}

// downloadModels descarrega os modelos indicados; log recebe mensagens de progresso.
func downloadModels(dir string, repos []string, log func(string)) error {
	client := &http.Client{Timeout: 0}
	type item struct {
		repo, file, url, dest string
		size                  int64
	}
	var items []item
	var total int64
	setStatus(func(s *dlStatus) { *s = dlStatus{Running: true, File: "a preparar…"} })
	for _, repo := range repos {
		files, err := listFiles(client, repo)
		if err != nil {
			return err
		}
		for _, f := range files {
			url := fmt.Sprintf("%s/%s/resolve/main/%s", hfBase, repo, f)
			dest := filepath.Join(dir, filepath.FromSlash(repo), filepath.FromSlash(f))
			size := headSize(client, url)
			if st, err := os.Stat(dest); err == nil && (size == 0 || st.Size() == size) {
				continue // já descarregado
			}
			items = append(items, item{repo, f, url, dest, size})
			total += size
		}
	}
	setStatus(func(s *dlStatus) { s.Total = total; s.Files = len(items) })
	if len(items) == 0 {
		log("Os modelos já estão todos descarregados.")
		return nil
	}
	log(fmt.Sprintf("A descarregar %d ficheiro(s), %.0f MB, para %s", len(items), float64(total)/1e6, dir))
	for i, it := range items {
		setStatus(func(s *dlStatus) { s.Model = it.repo; s.File = it.file; s.FileNo = i + 1 })
		log(fmt.Sprintf("[%d/%d] %s/%s (%.0f MB)", i+1, len(items), it.repo, it.file, float64(it.size)/1e6))
		if err := os.MkdirAll(filepath.Dir(it.dest), 0o755); err != nil {
			return err
		}
		res, err := client.Get(it.url)
		if err != nil {
			return err
		}
		if res.StatusCode != 200 {
			res.Body.Close()
			return fmt.Errorf("erro %d ao descarregar %s", res.StatusCode, it.file)
		}
		part := it.dest + ".part"
		out, err := os.Create(part)
		if err != nil {
			res.Body.Close()
			return err
		}
		_, err = io.Copy(&progressWriter{w: out, on: func(n int64) { setStatus(func(s *dlStatus) { s.Done += n }) }}, res.Body)
		res.Body.Close()
		out.Close()
		if err != nil {
			os.Remove(part)
			return err
		}
		if err := os.Rename(part, it.dest); err != nil {
			return err
		}
	}
	log("Concluído. A transcrição já funciona sem internet.")
	return nil
}

// runDownloadCLI: OtoDita.exe --descarregar-modelos
func runDownloadCLI() {
	dir := modelsDir()
	last := time.Now()
	go func() {
		for {
			time.Sleep(2 * time.Second)
			s := getStatus()
			if !s.Running {
				return
			}
			if s.Total > 0 && time.Since(last) > 2*time.Second {
				fmt.Printf("  … %.0f%% (%.0f / %.0f MB)\n", s.Percent, float64(s.Done)/1e6, float64(s.Total)/1e6)
			}
		}
	}()
	err := downloadModels(dir, knownModels, func(m string) { fmt.Println(m); last = time.Now() })
	setStatus(func(s *dlStatus) { s.Running = false; s.Finished = true })
	if err != nil {
		fmt.Println()
		fmt.Println("ERRO:", err)
		fmt.Println("Confirme que este computador tem acesso à internet (huggingface.co).")
		fmt.Println("Pode descarregar noutro computador e copiar a pasta «models» para junto do OtoDita.exe.")
	}
	fmt.Println()
	fmt.Println("Prima Enter para fechar.")
	_, _ = fmt.Scanln()
}

// handlers HTTP usados pelas Definições da aplicação
func downloadHandler(dir string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == http.MethodPost {
			if getStatus().Running {
				w.WriteHeader(http.StatusConflict)
				_ = json.NewEncoder(w).Encode(getStatus())
				return
			}
			repo := r.URL.Query().Get("model")
			repos := knownModels
			for _, k := range knownModels {
				if k == repo {
					repos = []string{repo}
				}
			}
			go func() {
				err := downloadModels(dir, repos, func(m string) { fmt.Println(m) })
				setStatus(func(s *dlStatus) {
					s.Running = false
					s.Finished = true
					if err != nil {
						s.Error = err.Error()
					}
				})
			}()
		}
		_ = json.NewEncoder(w).Encode(getStatus())
	})
}
