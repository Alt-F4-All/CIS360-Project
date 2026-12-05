import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import com.sun.net.httpserver.*;
import java.util.List;
import java.util.ArrayList;

public class ApiServer {

    private static final Gson GSON = new Gson();
    record ErrorResponse(String error) {}
    record PlayersResponse(List<String> players) {}
    record ForecastRequest(String position, String playerName) {}
    record ForecastResponse(String playerName, String position, int gamesPlayed, List<Forecasting.StatForecast> stats) {}

    static void sendJson(HttpExchange ex, int status, Object body) throws IOException {
        byte[] bytes = GSON.toJson(body).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(bytes); }
    }

    static void sendError(HttpExchange ex, int status, String message) throws IOException {
        sendJson(ex, status, new ErrorResponse(message));
    }

    static String getQueryParam(HttpExchange ex, String key) {
        String query = ex.getRequestURI().getRawQuery();
        if (query == null) return null;
        for (String pair : query.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv.length == 2 && kv[0].equals(key)) {
                return URLDecoder.decode(kv[1], StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    static void handlePlayers(HttpExchange ex) throws IOException {
        try {
            // Only GET is allowed
            if (!ex.getRequestMethod().equals("GET")) {
                sendError(ex, 405, "Use GET for /api/players");
                return;
            }

            // read ?position=... from the URL
            String position = getQueryParam(ex, "position");
            if (position == null || position.isBlank()) {
                sendError(ex, 400, "Missing required query parameter: position");
                return;
            }
            position = position.trim().toUpperCase();

            // only QB, RB, and WR are supported
            if (DefaultStats.getStats(position).isEmpty()) {
                sendError(ex, 400, "Unsupported position '" + position + "'. Use QB, RB, or WR.");
                return;
            }

            // Get the data and send to website
            List<String> players = StatsScraping.playerNamesByPosition(position);
            sendJson(ex, 200, new PlayersResponse(players));
        } catch (Exception e) {
            e.printStackTrace();
            sendError(ex, 500, "Internal server error");
        }
    }

    static void handleForecasts(HttpExchange ex) throws IOException {
        try {
            // Only POST is allowed
            if (!ex.getRequestMethod().equals("POST")) {
                sendError(ex, 405, "Use POST for /api/forecasts");
                return;
            }

            // Read and parse the JSON body
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            ForecastRequest req;
            try {
                req = GSON.fromJson(body, ForecastRequest.class);
            } catch (JsonParseException e) {
                sendError(ex, 400, "Request body must be valid JSON");
                return;
            }
            if (req == null || req.position() == null || req.position().isBlank()
                || req.playerName() == null || req.playerName().isBlank()) {
                sendError(ex, 400, "Request body must include 'position' and 'playerName'");
                return;
            }
            String position = req.position().trim().toUpperCase();
            String playerName = req.playerName().trim();

            // checks if position is supported
            if (DefaultStats.getStats(position).isEmpty()) {
                sendError(ex, 400, "Unsupported position '" + position + "'. Use QB, RB, or WR.");
                return;
            }

            // check if the player exists
            List<String[]> rows = StatsScraping.playerStatsAllWeeks(playerName);
            if (rows.isEmpty()) {
                sendError(ex, 404, "Player '" + playerName + "' not found");
                return;
            }

            // check that the player's actual position matches the request
            String actualPosition = rows.get(0)[StatsScraping.findHeaderIndex("position_group")];
            if (!actualPosition.equals(position)) {
                sendError(ex, 400, playerName + " is a " + actualPosition + ", not a " + position);
                return;
            }

            // ensure player has exactly 17 regular-season games?
            if (rows.size() != 17) {
                sendError(ex, 422, playerName + " has " + rows.size() + " regular-season games; exactly 17 are required");
                return;
            }

            // Turn the rows into numbers and forecast each stat
            String[] statNames = StatsScraping.getDefaultStatistics(rows);
            List<float[]> series;
            try {
                series = StatsScraping.parseWeeksForForecasting(rows);
            } catch (NumberFormatException e) {
                sendError(ex, 422, "Player data contains a missing or non-numeric stat value");
                return;
            }

            List<Forecasting.StatForecast> stats = new ArrayList<>();
            for (int i = 0; i < series.size(); i++) {
                stats.add(Forecasting.forecastStat(series.get(i), statNames[i]));
            }

            // send the player's forecast to the website
            sendJson(ex, 200, new ForecastResponse(playerName, position, rows.size(), stats));
        } catch (Exception e) {
            e.printStackTrace();
            sendError(ex, 500, "Internal server error");
        }
    }

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 8080), 0);
        server.createContext("/api/players", ApiServer::handlePlayers);
        server.createContext("/api/forecasts", ApiServer::handleForecasts);
        server.start();
        System.out.println("API listening on http://localhost:8080");
    }
    
}
