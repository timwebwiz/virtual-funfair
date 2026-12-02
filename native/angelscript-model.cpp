#include <angelscript.h>
#include <cmath>
#include <string>
#include <vector>

namespace {
std::vector<float> parts;
std::string error;
unsigned int lines;

void message(const asSMessageInfo *info, void *) {
  if (info->type == asMSGTYPE_ERROR) {
    error += std::string(info->section) + ":" + std::to_string(info->row) + ": " + info->message + "\n";
  }
}

void limit(asIScriptContext *context, void *) {
  if (++lines > 100000) context->SetException("Model script exceeded its execution limit");
}

void addPart(asIScriptGeneric *call) {
  if (parts.size() >= 9000) {
    asGetActiveContext()->SetException("Model has too many parts");
    return;
  }
  parts.push_back(static_cast<float>(call->GetArgDWord(0)));
  parts.push_back(static_cast<float>(call->GetArgDWord(1)));
  for (int i = 2; i < 9; ++i) {
    float value = call->GetArgFloat(i);
    if (!std::isfinite(value)) {
      asGetActiveContext()->SetException("Model part has a non-finite value");
      return;
    }
    parts.push_back(value);
  }
}
}

extern "C" {
int build_model(const char *script, int kind) {
  parts.clear(); error.clear(); lines = 0;
  asIScriptEngine *engine = asCreateScriptEngine();
  if (!engine) { error = "Unable to create AngelScript engine"; return 0; }
  engine->SetMessageCallback(asFUNCTION(message), nullptr, asCALL_CDECL);
  int result = engine->RegisterGlobalFunction(
      "void part(int, int, float, float, float, float, float, float, float)",
      asFUNCTION(addPart), asCALL_GENERIC);
  asIScriptModule *module = engine->GetModule("nature", asGM_ALWAYS_CREATE);
  if (result >= 0) result = module->AddScriptSection("wildlife", script);
  if (result >= 0) result = module->Build();
  asIScriptFunction *function = result >= 0 ? module->GetFunctionByDecl("void build(int)") : nullptr;
  if (result >= 0 && !function) error = "Missing void build(int) function";
  if (function) {
    asIScriptContext *context = engine->CreateContext();
    if (!context) error = "Unable to create AngelScript context";
    else {
      context->SetLineCallback(asFUNCTION(limit), nullptr, asCALL_CDECL);
      result = context->Prepare(function);
      if (result >= 0) result = context->SetArgDWord(0, kind);
      if (result >= 0) result = context->Execute();
      if (result != asEXECUTION_FINISHED) {
        const char *description = context->GetExceptionString();
        error = description ? description : "AngelScript execution failed";
      }
      context->Release();
    }
  }
  engine->ShutDownAndRelease();
  if (result < 0 && error.empty()) error = "AngelScript compilation failed";
  return error.empty() && function && result == asEXECUTION_FINISHED ? 1 : 0;
}
const float *model_parts() { return parts.data(); }
int model_part_count() { return static_cast<int>(parts.size() / 9); }
const char *model_error() { return error.c_str(); }
}
