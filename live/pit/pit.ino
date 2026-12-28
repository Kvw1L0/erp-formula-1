// ArduinoJson 7, ESP32. GPIO 27 a GND mediante botón. Usar solo en LAN privada.
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
const int team=0;
const char *url="http://192.168.1.20:4080/api";
const char *deviceKey="CAMBIAR";
bool post(JsonDocument &body, JsonDocument &out){
 HTTPClient http;
 http.begin(url);
 http.setTimeout(2000);
 http.addHeader("Content-Type","application/json");
 String data;
 serializeJson(body,data);
 bool ok=http.POST(data)==200 && !deserializeJson(out,http.getString());
 http.end();
 return ok;
}
void setup(){
 Serial.begin(115200);
 pinMode(27,INPUT_PULLUP);
 WiFi.begin("RED","CLAVE_WIFI");
 WiFi.setAutoReconnect(true);
}
void loop(){
 delay(40);
 if(digitalRead(27)!=LOW)return;
 while(digitalRead(27)==LOW)delay(40);
 if(WiFi.status()!=WL_CONNECTED)return;
 JsonDocument body,state,result;
 body["op"]="state";
 if(!post(body,state)||state["phase"]!="run")return;
 body["op"]="pit";
 body["id"]=team;
 body["key"]=deviceKey;
 body["round"]=state["round"].as<String>();
 Serial.println(post(body,result)?"PIT OK":"Sin confirmar");
}
