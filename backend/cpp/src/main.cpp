#include <chrono>
#include <cstdlib>
#include <ctime>
#include <mutex>
#include <string>
#include <unordered_map>

#include <crow.h>
#include <curl/curl.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;
namespace {
constexpr const char* ptax_base = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata";
constexpr auto cache_lifetime = std::chrono::seconds(45);
std::mutex cache_mutex;
struct Cached { std::chrono::steady_clock::time_point created; json payload; };
std::unordered_map<int, Cached> cache;

std::string date_string(std::time_t value) {
  std::tm utc{};
#ifdef _WIN32
  gmtime_s(&utc, &value);
#else
  gmtime_r(&value, &utc);
#endif
  char buffer[16];
  std::strftime(buffer, sizeof(buffer), "%m-%d-%Y", &utc);
  return buffer;
}

size_t receive(char* data, size_t size, size_t count, void* target) {
  static_cast<std::string*>(target)->append(data, size * count);
  return size * count;
}

json fetch_ptax(int days) {
  const auto now = std::time(nullptr);
  const auto start = now - static_cast<std::time_t>(days) * 24 * 60 * 60;
  const std::string url = std::string(ptax_base) + "/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@dataInicial='" + date_string(start) + "'&@dataFinalCotacao='" + date_string(now) + "'&$format=json&$top=1000";
  CURL* handle = curl_easy_init();
  if (!handle) throw std::runtime_error("Não foi possível iniciar libcurl");
  std::string body;
  curl_easy_setopt(handle, CURLOPT_URL, url.c_str());
  curl_easy_setopt(handle, CURLOPT_WRITEFUNCTION, receive);
  curl_easy_setopt(handle, CURLOPT_WRITEDATA, &body);
  curl_easy_setopt(handle, CURLOPT_FOLLOWLOCATION, 1L);
  curl_easy_setopt(handle, CURLOPT_TIMEOUT, 15L);
  curl_easy_setopt(handle, CURLOPT_USERAGENT, "PTAX-Pulse/1.0");
  const CURLcode result = curl_easy_perform(handle);
  long status = 0;
  curl_easy_getinfo(handle, CURLINFO_RESPONSE_CODE, &status);
  curl_easy_cleanup(handle);
  if (result != CURLE_OK || status < 200 || status >= 300) throw std::runtime_error("A fonte PTAX não respondeu com sucesso");
  auto payload = json::parse(body);
  if (!payload.contains("value") || !payload["value"].is_array()) throw std::runtime_error("Resposta PTAX inválida");
  return payload;
}

int requested_days(const crow::request& request) {
  const char* raw = request.url_params.get("days");
  if (!raw) return 30;
  try {
    const int value = std::stoi(raw);
    if (value >= 1 && value <= 365) return value;
  } catch (...) {}
  return 0;
}
}

int main() {
  curl_global_init(CURL_GLOBAL_DEFAULT);
  crow::SimpleApp app;
  CROW_ROUTE(app, "/api/health")([] {
    return crow::response(200, json{{"status", "ok"}, {"provider", "Banco Central do Brasil — PTAX"}}.dump());
  });
  CROW_ROUTE(app, "/api/quotes")([](const crow::request& request) {
    const int days = requested_days(request);
    if (days == 0) return crow::response(400, json{{"detail", "days deve estar entre 1 e 365"}}.dump());
    const auto now = std::chrono::steady_clock::now();
    {
      std::lock_guard<std::mutex> guard(cache_mutex);
      const auto found = cache.find(days);
      if (found != cache.end() && now - found->second.created < cache_lifetime)
        return crow::response(200, found->second.payload.dump());
    }
    try {
      auto payload = fetch_ptax(days);
      {
        std::lock_guard<std::mutex> guard(cache_mutex);
        cache[days] = Cached{now, payload};
      }
      crow::response response(200, payload.dump());
      response.set_header("Content-Type", "application/json; charset=utf-8");
      response.set_header("Access-Control-Allow-Origin", "*");
      return response;
    } catch (const std::exception& error) {
      return crow::response(502, json{{"detail", error.what()}}.dump());
    }
  });
  app.bindaddr(std::getenv("HOST") ? std::getenv("HOST") : "127.0.0.1")
     .port(std::getenv("PORT") ? std::stoi(std::getenv("PORT")) : 8000)
     .multithreaded().run();
  curl_global_cleanup();
}
